// SPDX-FileCopyrightText: Cloud Imperium Games
//
// SPDX-License-Identifier: LicenseRef-StarCitizen-Developer-Terms

use serde::Serialize;
use std::sync::{Arc, MutexGuard, PoisonError};
use tauri::{AppHandle, Emitter};
use tokio::sync::Mutex;
use tokio_util::sync::CancellationToken;
use tonic::{Code, Status};

use sc_telemetry_client::{ContractLatch, Link, Passphrase};

use crate::lang::tr;
use crate::proto::game_telemetry_service_client::GameTelemetryServiceClient;
use crate::proto::TelemetryStreamRequest;
use crate::types::JsTelemetryFrame;

type TelemetryClient = GameTelemetryServiceClient<Link>;

fn telemetry_client(link: &Link) -> TelemetryClient {
    sc_telemetry_client::service_client(link)
}

fn parse_passphrase(pasted: &str) -> Result<Passphrase, String> {
    match Passphrase::parse(pasted) {
        Ok(Some(passphrase)) => Ok(passphrase),
        Ok(None) => Err(tr(
            "Entre la phrase de passe. Copie-la dans le jeu : Options > Comms, FOIP, VR & Head Tracking.",
            "Enter the passphrase. Copy it from the game: Options > Comms, FOIP, VR & Head Tracking.",
        )
        .to_string()),
        Err(e) => Err(tr(format!("Vérifie la phrase de passe : {e}."), format!("Check the passphrase: {e}."))),
    }
}

/// Payload of telemetry-disconnected: why the telemetry stream ended.
#[derive(Clone, Serialize)]
struct JsStreamEnd {
    /// "closed", "error" or "unauthenticated".
    reason: &'static str,
    message: Option<String>,
}

impl JsStreamEnd {
    fn from_status(status: &Status) -> Self {
        let reason = if status.code() == Code::Unauthenticated { "unauthenticated" } else { "error" };
        Self { reason, message: Some(status.to_string()) }
    }
}

pub struct GrpcClient {
    cancel_token: CancellationToken,
    handle: Option<tokio::task::JoinHandle<()>>,
    link: Option<Link>, // None while disconnected
}

impl GrpcClient {
    pub fn new() -> Self {
        Self {
            cancel_token: CancellationToken::new(),
            handle: None,
            link: None,
        }
    }
}

pub type SharedGrpcClient = Arc<Mutex<GrpcClient>>;

/// Holds only the newest frame. Don't push frames with `app.emit()`: it starves WebView2 rendering.
pub type LatestFrame = Arc<std::sync::Mutex<Option<JsTelemetryFrame>>>;

pub fn lock_frame(latest_frame: &LatestFrame) -> MutexGuard<'_, Option<JsTelemetryFrame>> {
    // Every write replaces the whole frame, so a poisoned lock still holds a valid value.
    latest_frame.lock().unwrap_or_else(PoisonError::into_inner)
}

async fn stop_stream(client: &mut GrpcClient) {
    client.cancel_token.cancel();
    if let Some(h) = client.handle.take() {
        let _ = h.await;
    }
}

/// Returns once TCP connects. A wrong passphrase arrives later as telemetry-disconnected, reason "unauthenticated".
pub async fn connect(
    app: AppHandle,
    client: &SharedGrpcClient,
    latest_frame: &LatestFrame,
    address: String,
    passphrase: String,
) -> Result<(), String> {
    let passphrase = parse_passphrase(&passphrase)?;

    let mut guard = client.lock().await;
    stop_stream(&mut guard).await;
    *lock_frame(latest_frame) = None;

    let token = CancellationToken::new();
    guard.cancel_token = token.clone();

    eprintln!("[grpc] Connecting to {}", address);
    let link = sc_telemetry_client::connect(&address, Some(&passphrase))
        .await
        .map_err(|e| tr(format!("Connexion impossible : {e}"), format!("Connection failed: {e}")))?;

    let stream_client = telemetry_client(&link);
    guard.link = Some(link);

    // Don't await the stream open: on the main menu the game holds the headers until its first frame.
    let latest_frame = Arc::clone(latest_frame);
    let handle = tokio::spawn(stream_task(app, stream_client, token, address, latest_frame));

    guard.handle = Some(handle);
    eprintln!("[grpc] Socket up; stream task spawned, returning Ok");
    Ok(())
}

async fn stream_task(
    app: AppHandle,
    mut grpc_client: TelemetryClient,
    token: CancellationToken,
    address: String,
    latest_frame: LatestFrame,
) {
    // NOTE: WebView2 freezes if an emit arrives before the connect() result dispatches.
    tokio::time::sleep(std::time::Duration::from_millis(100)).await;

    // Signal connected before the stream opens: a game on the main menu sends no frames.
    let _ = app.emit("telemetry-connected", &address);
    eprintln!("[grpc] Emitted telemetry-connected");

    eprintln!("[grpc] Opening telemetry stream");
    let mut stream = tokio::select! {
        _ = token.cancelled() => {
            eprintln!("[grpc] Cancelled before stream opened");
            return;
        }
        // Cancel-safe: dropping the pending stream-open RPC loses nothing.
        res = grpc_client.telemetry_stream(TelemetryStreamRequest {}) => match res {
            Ok(response) => response.into_inner(),
            Err(e) => {
                eprintln!("[grpc] Stream RPC failed: {}", e);
                let _ = app.emit("telemetry-disconnected", JsStreamEnd::from_status(&e));
                return;
            }
        }
    };

    let mut frame_count: u64 = 0;
    // One latch per stream, so that a reconnect starts without a contract.
    let mut contracts = ContractLatch::default();

    loop {
        tokio::select! {
            _ = token.cancelled() => {
                eprintln!("[grpc] Stream cancelled");
                break;
            }
            // Cancel-safe: Streaming::message() keeps partial data in the stream, not in the future.
            msg = stream.message() => {
                match msg {
                    Ok(Some(frame)) => {
                        frame_count += 1;
                        contracts.absorb(&frame);
                        let frame = JsTelemetryFrame::from_response(frame, contracts.current());
                        *lock_frame(&latest_frame) = Some(frame);

                        if frame_count <= 3 || frame_count.is_multiple_of(1000) {
                            eprintln!("[grpc] Stored frame {}", frame_count);
                        }
                    }
                    Ok(None) => {
                        eprintln!("[grpc] Stream ended (server closed)");
                        let _ = app.emit("telemetry-disconnected", JsStreamEnd { reason: "closed", message: None });
                        break;
                    }
                    Err(e) => {
                        eprintln!("[grpc] Stream error: {}", e);
                        let _ = app.emit("telemetry-disconnected", JsStreamEnd::from_status(&e));
                        break;
                    }
                }
            }
        }
    }
}

pub async fn disconnect(client: &SharedGrpcClient, latest_frame: &LatestFrame) {
    eprintln!("[grpc] Disconnecting");
    let mut guard = client.lock().await;
    stop_stream(&mut guard).await;
    guard.link = None;
    *lock_frame(latest_frame) = None;
    eprintln!("[grpc] Disconnected");
}
