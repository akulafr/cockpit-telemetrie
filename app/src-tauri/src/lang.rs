// Langue des messages que ce programme renvoie à l'interface, choisie dans l'interface (commande set_lang).
//
// Ajout à l'app. Chaque message s'écrit dans les deux langues là où il est produit : tr("français", "anglais").

use std::sync::atomic::{AtomicBool, Ordering};

static ENGLISH: AtomicBool = AtomicBool::new(false);

pub fn set(lang: &str) {
    ENGLISH.store(lang == "en", Ordering::Relaxed);
}

pub fn tr<T>(fr: T, en: T) -> T {
    if ENGLISH.load(Ordering::Relaxed) { en } else { fr }
}
