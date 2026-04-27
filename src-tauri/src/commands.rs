use crate::clearml::{
    api_base_from_web_url, ClearMLClient, ProjectsPage, TasksPage,
};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use tauri_plugin_store::StoreExt;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Server {
    pub name: String,
    pub url: String,
}

const SERVERS_STORE: &str = "servers.json";
const SERVERS_KEY: &str = "servers";
const SESSIONS_STORE: &str = "sessions.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Session {
    token: String,
}

// In-memory cache of resolved user names, keyed by "server_url|user_id".
// Shared across command invocations for the lifetime of the app.
pub struct UserCache(pub Mutex<HashMap<String, String>>);

impl Default for UserCache {
    fn default() -> Self {
        UserCache(Mutex::new(HashMap::new()))
    }
}

// ---------------- Server management ----------------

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
    let store = app.store(SERVERS_STORE).map_err(|e| e.to_string())?;
    let mut servers = load_servers_from_store(&store);
    if let Some(existing) = servers.iter_mut().find(|s| s.url == url) {
        existing.name = name;
    } else {
        servers.push(Server { name, url });
    }
    store.set(
        SERVERS_KEY,
        serde_json::to_value(&servers).map_err(|e| e.to_string())?,
    );
    store.save().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn list_servers(app: tauri::AppHandle) -> Result<Vec<Server>, String> {
    let store = app.store(SERVERS_STORE).map_err(|e| e.to_string())?;
    Ok(load_servers_from_store(&store))
}

#[tauri::command]
pub async fn delete_server(app: tauri::AppHandle, url: String) -> Result<(), String> {
    let store = app.store(SERVERS_STORE).map_err(|e| e.to_string())?;
    let mut servers = load_servers_from_store(&store);
    servers.retain(|s| s.url != url);
    store.set(
        SERVERS_KEY,
        serde_json::to_value(&servers).map_err(|e| e.to_string())?,
    );
    store.save().map_err(|e| e.to_string())?;
    // Also clear the session for this URL
    if let Ok(session_store) = app.store(SESSIONS_STORE) {
        session_store.delete(&url);
        let _ = session_store.save();
    }
    Ok(())
}

fn load_servers_from_store(store: &tauri_plugin_store::Store<tauri::Wry>) -> Vec<Server> {
    store
        .get(SERVERS_KEY)
        .and_then(|v| serde_json::from_value(v.clone()).ok())
        .unwrap_or_default()
}

// ---------------- Session helpers ----------------

fn save_session(app: &tauri::AppHandle, server_url: &str, token: &str) -> Result<(), String> {
    let store = app.store(SESSIONS_STORE).map_err(|e| e.to_string())?;
    let session = Session {
        token: token.to_string(),
    };
    store.set(
        server_url,
        serde_json::to_value(&session).map_err(|e| e.to_string())?,
    );
    store.save().map_err(|e| e.to_string())?;
    Ok(())
}

fn get_session(app: &tauri::AppHandle, server_url: &str) -> Option<Session> {
    let store = app.store(SESSIONS_STORE).ok()?;
    let v = store.get(server_url)?;
    serde_json::from_value::<Session>(v.clone()).ok()
}

fn clear_session(app: &tauri::AppHandle, server_url: &str) -> Result<(), String> {
    let store = app.store(SESSIONS_STORE).map_err(|e| e.to_string())?;
    store.delete(server_url);
    store.save().map_err(|e| e.to_string())?;
    Ok(())
}

// ---------------- ClearML commands ----------------

#[tauri::command]
pub async fn clearml_login_key(
    app: tauri::AppHandle,
    server_url: String,
    access_key: String,
    secret_key: String,
) -> Result<(), String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let api_base = api_base_from_web_url(&server_url).map_err(String::from)?;
    let client = ClearMLClient::new(api_base).map_err(String::from)?;
    let token = client
        .login_with_key(&access_key, &secret_key)
        .await
        .map_err(String::from)?;
    save_session(&app, &server_url, &token)?;
    Ok(())
}

#[tauri::command]
pub async fn clearml_login_password(
    app: tauri::AppHandle,
    server_url: String,
    username: String,
    password: String,
) -> Result<(), String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let api_base = api_base_from_web_url(&server_url).map_err(String::from)?;
    let client = ClearMLClient::new(api_base).map_err(String::from)?;
    let token = client
        .login_with_password(&username, &password)
        .await
        .map_err(String::from)?;
    save_session(&app, &server_url, &token)?;
    Ok(())
}

#[tauri::command]
pub fn clearml_logout(app: tauri::AppHandle, server_url: String) -> Result<(), String> {
    clear_session(&app, &server_url.trim_end_matches('/').to_string())
}

#[tauri::command]
pub fn clearml_is_signed_in(app: tauri::AppHandle, server_url: String) -> bool {
    get_session(&app, server_url.trim_end_matches('/')).is_some()
}

#[tauri::command]
pub async fn clearml_list_projects(
    app: tauri::AppHandle,
    server_url: String,
    search: Option<String>,
    page: u32,
    page_size: u32,
    scroll_id: Option<String>,
) -> Result<ProjectsPage, String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let session = get_session(&app, &server_url).ok_or_else(|| "Not signed in".to_string())?;
    let api_base = api_base_from_web_url(&server_url).map_err(String::from)?;
    let client = ClearMLClient::new(api_base).map_err(String::from)?;
    client
        .get_projects(
            &session.token,
            search.as_deref(),
            page,
            page_size,
            scroll_id.as_deref(),
        )
        .await
        .map_err(String::from)
}

#[tauri::command]
pub async fn clearml_list_tasks(
    app: tauri::AppHandle,
    server_url: String,
    project_id: String,
    search: Option<String>,
    status_filters: Vec<String>,
    page_size: u32,
    scroll_id: Option<String>,
) -> Result<TasksPage, String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let session = get_session(&app, &server_url).ok_or_else(|| "Not signed in".to_string())?;
    let api_base = api_base_from_web_url(&server_url).map_err(String::from)?;
    let client = ClearMLClient::new(api_base).map_err(String::from)?;
    client
        .get_tasks(
            &session.token,
            &project_id,
            search.as_deref(),
            status_filters,
            page_size,
            scroll_id.as_deref(),
        )
        .await
        .map_err(String::from)
}

#[tauri::command]
pub async fn clearml_resolve_users(
    app: tauri::AppHandle,
    cache: tauri::State<'_, UserCache>,
    server_url: String,
    user_ids: Vec<String>,
) -> Result<HashMap<String, String>, String> {
    let server_url = server_url.trim_end_matches('/').to_string();

    // Consult cache
    let (cached, missing): (HashMap<String, String>, Vec<String>) = {
        let guard = cache.0.lock().unwrap();
        let mut cached = HashMap::new();
        let mut missing = Vec::new();
        for id in &user_ids {
            let key = format!("{}|{}", server_url, id);
            if let Some(name) = guard.get(&key) {
                cached.insert(id.clone(), name.clone());
            } else {
                missing.push(id.clone());
            }
        }
        (cached, missing)
    };

    if missing.is_empty() {
        return Ok(cached);
    }

    let session = get_session(&app, &server_url).ok_or_else(|| "Not signed in".to_string())?;
    let api_base = api_base_from_web_url(&server_url).map_err(String::from)?;
    let client = ClearMLClient::new(api_base).map_err(String::from)?;
    let fetched = client
        .get_users_by_ids(&session.token, missing)
        .await
        .map_err(String::from)?;

    // Fill cache
    {
        let mut guard = cache.0.lock().unwrap();
        for (id, name) in &fetched {
            let key = format!("{}|{}", server_url, id);
            guard.insert(key, name.clone());
        }
    }

    let mut combined = cached;
    combined.extend(fetched);
    Ok(combined)
}

fn session_client(
    app: &tauri::AppHandle,
    server_url: &str,
) -> Result<(ClearMLClient, String), String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let session = get_session(app, &server_url).ok_or_else(|| "Not signed in".to_string())?;
    let api_base = api_base_from_web_url(&server_url).map_err(String::from)?;
    let client = ClearMLClient::new(api_base).map_err(String::from)?;
    Ok((client, session.token))
}

#[tauri::command]
pub async fn clearml_get_task(
    app: tauri::AppHandle,
    server_url: String,
    task_id: String,
) -> Result<serde_json::Value, String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let (client, token) = session_client(&app, &server_url)?;
    client
        .get_task_by_id(&token, &task_id)
        .await
        .map_err(String::from)
}

#[tauri::command]
pub async fn clearml_get_task_log(
    app: tauri::AppHandle,
    server_url: String,
    task_id: String,
    batch_size: u32,
    navigate_earlier: bool,
    from_timestamp: Option<f64>,
    order: Option<String>,
) -> Result<serde_json::Value, String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let (client, token) = session_client(&app, &server_url)?;
    client
        .get_task_log(
            &token,
            &task_id,
            batch_size,
            navigate_earlier,
            from_timestamp,
            order.as_deref(),
        )
        .await
        .map_err(String::from)
}

#[tauri::command]
pub async fn clearml_get_scalar_metrics_and_variants(
    app: tauri::AppHandle,
    server_url: String,
    task_id: String,
) -> Result<serde_json::Value, String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let (client, token) = session_client(&app, &server_url)?;
    client
        .get_scalar_metrics_and_variants(&token, &task_id)
        .await
        .map_err(String::from)
}

#[tauri::command]
pub async fn clearml_scalar_metrics_iter_raw(
    app: tauri::AppHandle,
    server_url: String,
    task_id: String,
    metric: serde_json::Value,
    key: Option<String>,
    batch_size: Option<u32>,
    scroll_id: Option<String>,
) -> Result<serde_json::Value, String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let (client, token) = session_client(&app, &server_url)?;
    client
        .scalar_metrics_iter_raw(
            &token,
            &task_id,
            metric,
            key.as_deref(),
            batch_size,
            scroll_id.as_deref(),
        )
        .await
        .map_err(String::from)
}

#[tauri::command]
pub async fn clearml_scalar_metrics_iter_histogram(
    app: tauri::AppHandle,
    server_url: String,
    task_id: String,
    key: Option<String>,
    samples: Option<u32>,
) -> Result<serde_json::Value, String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let (client, token) = session_client(&app, &server_url)?;
    client
        .scalar_metrics_iter_histogram(&token, &task_id, key.as_deref(), samples)
        .await
        .map_err(String::from)
}

#[tauri::command]
pub async fn clearml_get_task_plots(
    app: tauri::AppHandle,
    server_url: String,
    task_id: String,
    iters: Option<u32>,
    scroll_id: Option<String>,
    no_scroll: Option<bool>,
) -> Result<serde_json::Value, String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let (client, token) = session_client(&app, &server_url)?;
    client
        .get_task_plots(
            &token,
            &task_id,
            iters,
            scroll_id.as_deref(),
            no_scroll.unwrap_or(false),
        )
        .await
        .map_err(String::from)
}

#[tauri::command]
pub async fn clearml_get_task_metrics(
    app: tauri::AppHandle,
    server_url: String,
    task_ids: Vec<String>,
    event_type: Option<String>,
) -> Result<serde_json::Value, String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let (client, token) = session_client(&app, &server_url)?;
    client
        .get_task_metrics(&token, task_ids, event_type.as_deref())
        .await
        .map_err(String::from)
}

#[tauri::command]
pub async fn clearml_debug_images(
    app: tauri::AppHandle,
    server_url: String,
    metrics: Vec<serde_json::Value>,
    iters: Option<u32>,
    scroll_id: Option<String>,
    navigate_earlier: Option<bool>,
    refresh: Option<bool>,
) -> Result<serde_json::Value, String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let (client, token) = session_client(&app, &server_url)?;
    client
        .debug_images(
            &token,
            metrics,
            iters,
            scroll_id.as_deref(),
            navigate_earlier,
            refresh,
        )
        .await
        .map_err(String::from)
}

#[tauri::command]
pub async fn clearml_get_debug_image_sample(
    app: tauri::AppHandle,
    server_url: String,
    task_id: String,
    metric: String,
    variant: String,
    iteration: Option<i64>,
    scroll_id: Option<String>,
    refresh: bool,
    navigate_current_metric: bool,
) -> Result<serde_json::Value, String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let (client, token) = session_client(&app, &server_url)?;
    client
        .get_debug_image_sample(
            &token,
            &task_id,
            &metric,
            &variant,
            iteration,
            scroll_id.as_deref(),
            refresh,
            navigate_current_metric,
        )
        .await
        .map_err(String::from)
}

#[tauri::command]
pub async fn clearml_next_debug_image_sample(
    app: tauri::AppHandle,
    server_url: String,
    task_id: String,
    scroll_id: String,
    navigate_earlier: Option<bool>,
    next_iteration: Option<bool>,
) -> Result<serde_json::Value, String> {
    let server_url = server_url.trim_end_matches('/').to_string();
    let (client, token) = session_client(&app, &server_url)?;
    client
        .next_debug_image_sample(
            &token,
            &task_id,
            &scroll_id,
            navigate_earlier,
            next_iteration,
        )
        .await
        .map_err(String::from)
}

#[derive(Debug, Serialize)]
pub struct FetchedBytes {
    pub data_base64: String,
    pub mime: Option<String>,
}

fn allowed_fetch_url(url: &str) -> bool {
    let u = url.trim();
    u.starts_with("https://") || u.starts_with("http://")
}

/// GET a URL with the ClearML Bearer token (for fileserver images).
#[tauri::command]
pub async fn clearml_fetch_url_base64(
    app: tauri::AppHandle,
    server_url: String,
    url: String,
) -> Result<FetchedBytes, String> {
    if !allowed_fetch_url(&url) {
        return Err("Only http(s) URLs are allowed".to_string());
    }
    let server_url = server_url.trim_end_matches('/').to_string();
    let (client, token) = session_client(&app, &server_url)?;
    let (bytes, mime) = client
        .fetch_url_bearer(&token, &url)
        .await
        .map_err(String::from)?;
    Ok(FetchedBytes {
        data_base64: STANDARD.encode(&bytes),
        mime,
    })
}
