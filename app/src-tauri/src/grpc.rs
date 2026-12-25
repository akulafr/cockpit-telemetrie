// SPDX-FileCopyrightText: Cloud Imperium Games
//
// SPDX-License-Identifier: LicenseRef-StarCitizen-Developer-Terms

use serde::Serialize;
use std::sync::{Arc, MutexGuard, PoisonError};
use tauri::{AppHandle, Emitter};
use tokio::sync::Mutex;
use tokio_util::sync::CancellationToken;
use tonic::{Code, Status, Streaming};

use sc_telemetry_client::{ContractLatch, Link, Passphrase};

use crate::lang::tr;
use crate::proto::game_telemetry_service_client::GameTelemetryServiceClient;
use crate::proto::{TelemetryStreamRequest, TelemetryStreamResponse};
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

/// Lien vers le jeu, seulement tant qu'il envoie des trames.
pub async fn live_link(client: &SharedGrpcClient, latest_frame: &LatestFrame) -> Option<Link> {
    let guard = client.lock().await;
    let live = lock_frame(latest_frame).is_some();
    guard.link.clone().filter(|_| live)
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
    let stream = tokio::select! {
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

    if let Some(end) = read_frames(stream, &token, &latest_frame).await {
        let _ = app.emit("telemetry-disconnected", end);
    }
}

/// Stores each frame until the stream ends. Returns why it ended, or None when cancelled.
///
/// The last frame is dropped when the stream ends, so the relay never serves it as current.
/// This cannot erase a newer stream's frame: connect() waits for this task before it starts another.
async fn read_frames(
    mut stream: Streaming<TelemetryStreamResponse>,
    token: &CancellationToken,
    latest_frame: &LatestFrame,
) -> Option<JsStreamEnd> {
    let mut frame_count: u64 = 0;
    // One latch per stream, so that a reconnect starts without a contract.
    let mut contracts = ContractLatch::default();

    let end = loop {
        tokio::select! {
            _ = token.cancelled() => {
                eprintln!("[grpc] Stream cancelled");
                break None;
            }
            // Cancel-safe: Streaming::message() keeps partial data in the stream, not in the future.
            msg = stream.message() => {
                match msg {
                    Ok(Some(frame)) => {
                        frame_count += 1;
                        contracts.absorb(&frame);
                        let frame = JsTelemetryFrame::from_response(frame, contracts.current());
                        *lock_frame(latest_frame) = Some(frame);

                        if frame_count <= 3 || frame_count.is_multiple_of(1000) {
                            eprintln!("[grpc] Stored frame {}", frame_count);
                        }
                    }
                    Ok(None) => {
                        eprintln!("[grpc] Stream ended (server closed)");
                        break Some(JsStreamEnd { reason: "closed", message: None });
                    }
                    Err(e) => {
                        eprintln!("[grpc] Stream error: {}", e);
                        break Some(JsStreamEnd::from_status(&e));
                    }
                }
            }
        }
    };
    *lock_frame(latest_frame) = None;
    end
}

pub async fn disconnect(client: &SharedGrpcClient, latest_frame: &LatestFrame) {
    eprintln!("[grpc] Disconnecting");
    let mut guard = client.lock().await;
    stop_stream(&mut guard).await;
    guard.link = None;
    *lock_frame(latest_frame) = None;
    eprintln!("[grpc] Disconnected");
}

#[cfg(test)]
mod tests {
    use super::*;
    use sc_telemetry_mock::{sample_frames, AfterFrames, MockServer};
    use std::time::Duration;

    /// Lit le faux serveur jusqu'à la fin du flux. Renvoie la raison, et si une trame a bien été disponible avant.
    async fn read_until_end(after: AfterFrames) -> (&'static str, bool, LatestFrame) {
        let mock = MockServer::builder().frames(sample_frames(5)).interval(Duration::from_millis(50)).after_frames(after).start().await;
        let link = sc_telemetry_client::connect(&mock.addr().to_string(), None).await.unwrap();
        let stream = telemetry_client(&link).telemetry_stream(TelemetryStreamRequest {}).await.unwrap().into_inner();
        let (latest, token) = (LatestFrame::default(), CancellationToken::new());
        let mut seen = false;
        let watch = async {
            loop {
                tokio::time::sleep(Duration::from_millis(5)).await;
                seen |= lock_frame(&latest).is_some();
            }
        };
        let end = tokio::select! {
            end = read_frames(stream, &token, &latest) => end.expect("fin sans annulation"),
            () = watch => unreachable!(),
        };
        (end.reason, seen, latest)
    }

    #[tokio::test]
    async fn last_frame_is_dropped_when_the_stream_ends() {
        for (after, want) in [(AfterFrames::EndStream, "closed"), (AfterFrames::Abort { code: Code::Unavailable, message: "coupure".into() }, "error")] {
            let (reason, seen, latest) = read_until_end(after).await;
            assert_eq!((reason, seen), (want, true));
            assert!(lock_frame(&latest).is_none(), "trame encore lisible après la fin du flux ({want})");
        }
    }
}
