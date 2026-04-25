use serde::{Deserialize, Serialize};
use tauri_plugin_store::StoreExt;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Server {
    pub name: String,
    pub url: String,
}

const STORE_FILE: &str = "servers.json";
const STORE_KEY: &str = "servers";

#[tauri::command]
pub async fn validate_url(url: String) -> Result<bool, String> {
    let url = url.trim_end_matches('/').to_string();
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .danger_accept_invalid_certs(true)
        .build()
        .map_err(|e| e.to_string())?;

    match client.get(&url).send().await {
        Ok(resp) => Ok(resp.status().is_success() || resp.status().is_redirection()),
        Err(e) => Err(format!("Cannot reach server: {}", e)),
    }
}

#[tauri::command]
pub async fn save_server(app: tauri::AppHandle, name: String, url: String) -> Result<(), String> {
    let url = url.trim_end_matches('/').to_string();
    let store = app.store(STORE_FILE).map_err(|e| e.to_string())?;
    let mut servers = load_servers_from_store(&store);

    if let Some(existing) = servers.iter_mut().find(|s| s.url == url) {
        existing.name = name;
    } else {
        servers.push(Server { name, url });
    }

    store.set(STORE_KEY, serde_json::to_value(&servers).map_err(|e| e.to_string())?);
    store.save().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn list_servers(app: tauri::AppHandle) -> Result<Vec<Server>, String> {
    let store = app.store(STORE_FILE).map_err(|e| e.to_string())?;
    Ok(load_servers_from_store(&store))
}

#[tauri::command]
pub async fn delete_server(app: tauri::AppHandle, url: String) -> Result<(), String> {
    let store = app.store(STORE_FILE).map_err(|e| e.to_string())?;
    let mut servers = load_servers_from_store(&store);
    servers.retain(|s| s.url != url);
    store.set(STORE_KEY, serde_json::to_value(&servers).map_err(|e| e.to_string())?);
    store.save().map_err(|e| e.to_string())?;
    Ok(())
}

fn load_servers_from_store(store: &tauri_plugin_store::Store<tauri::Wry>) -> Vec<Server> {
    store
        .get(STORE_KEY)
        .and_then(|v| serde_json::from_value(v.clone()).ok())
        .unwrap_or_default()
}
