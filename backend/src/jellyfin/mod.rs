//! Typed Jellyfin API client. This is the ONLY place that talks to Jellyfin
//! (Constitution Principle VI). The frontend never calls Jellyfin directly.

pub mod auth;
pub mod client;
pub mod favorites;
pub mod library;
pub mod models;
pub mod playback;
pub mod playlists;
pub mod system;

pub use client::JellyfinClient;
