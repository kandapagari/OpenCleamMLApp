use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Deserializer, Serialize};
use std::collections::HashMap;

/// ClearML sometimes returns a plain user id string, sometimes `{ "id": "...", "name": "..." }`.
fn deserialize_opt_string_or_id_object<'de, D>(
    deserializer: D,
) -> Result<Option<String>, D::Error>
where
    D: Deserializer<'de>,
{
    let v = Option::<serde_json::Value>::deserialize(deserializer)?;
    Ok(match v {
        None => None,
        Some(serde_json::Value::String(s)) => Some(s),
        Some(serde_json::Value::Object(o)) => o
            .get("id")
            .and_then(|x| x.as_str())
            .map(|s| s.to_string())
            .or_else(|| {
                o.get("name")
                    .and_then(|x| x.as_str())
                    .map(|s| s.to_string())
            }),
        _ => None,
    })
}

/// Tags are usually `string[]`; tolerate empty or unexpected shapes.
fn deserialize_string_vec_flex<'de, D>(deserializer: D) -> Result<Vec<String>, D::Error>
where
    D: Deserializer<'de>,
{
    let v = Option::<serde_json::Value>::deserialize(deserializer)?;
    let Some(v) = v else {
        return Ok(vec![]);
    };
    match v {
        serde_json::Value::Array(arr) => {
            let mut out = Vec::new();
            for item in arr {
                if let Some(s) = item.as_str() {
                    out.push(s.to_string());
                } else if let Some(obj) = item.as_object() {
                    if let Some(s) = obj.get("name").and_then(|x| x.as_str()) {
                        out.push(s.to_string());
                    } else if let Some(s) = obj.get("tag").and_then(|x| x.as_str()) {
                        out.push(s.to_string());
                    }
                }
            }
            Ok(out)
        }
        serde_json::Value::String(s) => Ok(vec![s]),
        _ => Ok(vec![]),
    }
}

#[derive(Debug)]
pub enum ClearMLError {
    Http(String),
    Api(String),
    Parse(String),
}

impl std::fmt::Display for ClearMLError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ClearMLError::Http(s) => write!(f, "HTTP error: {}", s),
            ClearMLError::Api(s) => write!(f, "{}", s),
            ClearMLError::Parse(s) => write!(f, "Parse error: {}", s),
        }
    }
}

impl std::error::Error for ClearMLError {}

impl From<reqwest::Error> for ClearMLError {
    fn from(e: reqwest::Error) -> Self {
        ClearMLError::Http(e.to_string())
    }
}

impl From<ClearMLError> for String {
    fn from(e: ClearMLError) -> String {
        e.to_string()
    }
}

// Derive the URL of the API server from the web URL. The ClearML web UI
// typically runs on :8080 and the API server on :8008. If no port is present
// we assume the standard mapping.
pub fn api_base_from_web_url(web_url: &str) -> Result<String, ClearMLError> {
    let web = web_url.trim_end_matches('/');
    // Replace :8080 with :8008 if present; otherwise append :8008
    if let Some(idx) = web.rfind(':') {
        // Only consider the port segment after the last ':' and ensure it's numeric
        let after = &web[idx + 1..];
        if after.chars().all(|c| c.is_ascii_digit()) {
            // strip port and append :8008
            let base = &web[..idx];
            return Ok(format!("{}:8008", base));
        }
    }
    Ok(format!("{}:8008", web))
}

#[derive(Debug, Serialize, Deserialize)]
struct ApiEnvelope<T> {
    data: T,
    #[serde(default)]
    meta: Option<ApiMeta>,
}

#[derive(Debug, Serialize, Deserialize)]
struct ApiMeta {
    #[serde(default)]
    result_code: i32,
    #[serde(default)]
    result_msg: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct LoginData {
    token: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Project {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub basename: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default, deserialize_with = "deserialize_string_vec_flex")]
    pub tags: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_string_vec_flex")]
    pub system_tags: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_opt_string_or_id_object")]
    pub user: Option<String>,
    #[serde(default)]
    pub created: Option<String>,
    #[serde(default)]
    pub last_update: Option<String>,
    #[serde(default)]
    pub stats: Option<serde_json::Value>,
}

#[derive(Debug, Serialize, Deserialize)]
struct ProjectsRespData {
    #[serde(default)]
    projects: Vec<Project>,
    #[serde(default)]
    scroll_id: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ProjectsPage {
    pub projects: Vec<Project>,
    pub scroll_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Task {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub r#type: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub status_message: Option<String>,
    #[serde(default)]
    pub status_changed: Option<String>,
    #[serde(default)]
    pub comment: Option<String>,
    #[serde(default, deserialize_with = "deserialize_string_vec_flex")]
    pub tags: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_string_vec_flex")]
    pub system_tags: Vec<String>,
    #[serde(default, deserialize_with = "deserialize_opt_string_or_id_object")]
    pub user: Option<String>,
    #[serde(default, deserialize_with = "deserialize_opt_string_or_id_object")]
    pub project: Option<String>,
    #[serde(default, deserialize_with = "deserialize_opt_string_or_id_object")]
    pub parent: Option<String>,
    #[serde(default)]
    pub created: Option<String>,
    #[serde(default)]
    pub started: Option<String>,
    #[serde(default)]
    pub completed: Option<String>,
    #[serde(default)]
    pub last_update: Option<String>,
    #[serde(default)]
    pub active_duration: Option<i64>,
    #[serde(default)]
    pub last_iteration: Option<i64>,
    #[serde(default)]
    pub last_worker: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct TasksRespData {
    #[serde(default)]
    tasks: Vec<Task>,
    #[serde(default)]
    scroll_id: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct TasksPage {
    pub tasks: Vec<Task>,
    pub scroll_id: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct User {
    pub id: String,
    #[serde(default)]
    pub name: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
struct UsersRespData {
    #[serde(default)]
    users: Vec<User>,
}

pub struct ClearMLClient {
    api_base: String,
    client: reqwest::Client,
}

impl ClearMLClient {
    pub fn new(api_base: String) -> Result<Self, ClearMLError> {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(30))
            .danger_accept_invalid_certs(true)
            .build()?;
        Ok(Self { api_base, client })
    }

    fn endpoint(&self, path: &str) -> String {
        format!("{}/{}", self.api_base.trim_end_matches('/'), path)
    }

    async fn parse_json<T: for<'de> Deserialize<'de>>(
        resp: reqwest::Response,
    ) -> Result<T, ClearMLError> {
        let status = resp.status();
        let text = resp
            .text()
            .await
            .map_err(|e| ClearMLError::Http(e.to_string()))?;
        if !status.is_success() {
            // Try to extract meta.result_msg for a readable error
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(&text) {
                if let Some(msg) = v
                    .get("meta")
                    .and_then(|m| m.get("result_msg"))
                    .and_then(|m| m.as_str())
                {
                    return Err(ClearMLError::Api(format!(
                        "HTTP {}: {}",
                        status.as_u16(),
                        msg
                    )));
                }
            }
            return Err(ClearMLError::Api(format!(
                "HTTP {}: {}",
                status.as_u16(),
                text.chars().take(200).collect::<String>()
            )));
        }
        serde_json::from_str::<T>(&text)
            .map_err(|e| ClearMLError::Parse(format!("{}: {}", e, text.chars().take(200).collect::<String>())))
    }

    pub async fn login_with_key(
        &self,
        access_key: &str,
        secret_key: &str,
    ) -> Result<String, ClearMLError> {
        let creds = format!("{}:{}", access_key, secret_key);
        let auth = STANDARD.encode(creds.as_bytes());
        let resp = self
            .client
            .post(self.endpoint("auth.login"))
            .header("Authorization", format!("Basic {}", auth))
            .header("Content-Type", "application/json")
            .body("{}")
            .send()
            .await?;
        let env: ApiEnvelope<LoginData> = Self::parse_json(resp).await?;
        Ok(env.data.token)
    }

    pub async fn login_with_password(
        &self,
        username: &str,
        password: &str,
    ) -> Result<String, ClearMLError> {
        // Same endpoint; Basic auth with username:password
        self.login_with_key(username, password).await
    }

    pub async fn get_projects(
        &self,
        token: &str,
        search: Option<&str>,
        page: u32,
        page_size: u32,
        scroll_id: Option<&str>,
    ) -> Result<ProjectsPage, ClearMLError> {
        let mut body = serde_json::json!({
            "page_size": page_size,
            "order_by": ["-last_update"],
            "only_fields": [
                "name", "basename", "description", "tags", "system_tags",
                "created", "last_update", "user"
            ],
            "include_stats": true,
            "search_hidden": false,
        });
        if let Some(s) = search {
            if !s.is_empty() {
                body["search_text"] = serde_json::json!(s);
            }
        }
        if let Some(sid) = scroll_id {
            body["scroll_id"] = serde_json::json!(sid);
        } else {
            body["page"] = serde_json::json!(page);
        }
        let resp = self
            .client
            .post(self.endpoint("projects.get_all_ex"))
            .header("Authorization", format!("Bearer {}", token))
            .header("Content-Type", "application/json")
            .body(serde_json::to_vec(&body).unwrap())
            .send()
            .await?;
        let env: ApiEnvelope<ProjectsRespData> = Self::parse_json(resp).await?;
        Ok(ProjectsPage {
            projects: env.data.projects,
            scroll_id: env.data.scroll_id,
        })
    }

    pub async fn get_tasks(
        &self,
        token: &str,
        project_id: &str,
        search: Option<&str>,
        status_filters: Vec<String>,
        page_size: u32,
        scroll_id: Option<&str>,
    ) -> Result<TasksPage, ClearMLError> {
        let mut body = serde_json::json!({
            "project": [project_id],
            "include_subprojects": true,
            "page_size": page_size,
            "order_by": ["-last_update"],
            "only_fields": [
                "name", "type", "status", "status_message", "status_changed",
                "comment", "tags", "system_tags", "created", "last_update",
                "started", "completed", "user", "project", "parent",
                "active_duration", "last_iteration", "last_worker"
            ],
        });
        if let Some(s) = search {
            if !s.is_empty() {
                body["search_text"] = serde_json::json!(s);
            }
        }
        if !status_filters.is_empty() {
            body["status"] = serde_json::json!(status_filters);
        }
        if let Some(sid) = scroll_id {
            body["scroll_id"] = serde_json::json!(sid);
        }
        let resp = self
            .client
            .post(self.endpoint("tasks.get_all_ex"))
            .header("Authorization", format!("Bearer {}", token))
            .header("Content-Type", "application/json")
            .body(serde_json::to_vec(&body).unwrap())
            .send()
            .await?;
        let env: ApiEnvelope<TasksRespData> = Self::parse_json(resp).await?;
        Ok(TasksPage {
            tasks: env.data.tasks,
            scroll_id: env.data.scroll_id,
        })
    }

    pub async fn get_users_by_ids(
        &self,
        token: &str,
        ids: Vec<String>,
    ) -> Result<HashMap<String, String>, ClearMLError> {
        if ids.is_empty() {
            return Ok(HashMap::new());
        }
        let body = serde_json::json!({
            "id": ids,
            "only_fields": ["name"],
        });
        let resp = self
            .client
            .post(self.endpoint("users.get_all"))
            .header("Authorization", format!("Bearer {}", token))
            .header("Content-Type", "application/json")
            .body(serde_json::to_vec(&body).unwrap())
            .send()
            .await?;
        let env: ApiEnvelope<UsersRespData> = Self::parse_json(resp).await?;
        Ok(env
            .data
            .users
            .into_iter()
            .map(|u| (u.id, u.name.unwrap_or_default()))
            .collect())
    }

    pub async fn get_task_by_id(
        &self,
        token: &str,
        task_id: &str,
    ) -> Result<serde_json::Value, ClearMLError> {
        let body = serde_json::json!({ "task": task_id });
        let resp = self
            .client
            .post(self.endpoint("tasks.get_by_id"))
            .header("Authorization", format!("Bearer {}", token))
            .header("Content-Type", "application/json")
            .body(serde_json::to_vec(&body).unwrap())
            .send()
            .await?;
        let env: ApiEnvelope<serde_json::Value> = Self::parse_json(resp).await?;
        Ok(env
            .data
            .get("task")
            .cloned()
            .unwrap_or(serde_json::Value::Null))
    }

    pub async fn get_task_log(
        &self,
        token: &str,
        task_id: &str,
        batch_size: u32,
        navigate_earlier: bool,
        from_timestamp: Option<f64>,
        order: Option<&str>,
    ) -> Result<serde_json::Value, ClearMLError> {
        let mut body = serde_json::json!({
            "task": task_id,
            "batch_size": batch_size,
            "navigate_earlier": navigate_earlier,
        });
        if let Some(ts) = from_timestamp {
            body["from_timestamp"] = serde_json::json!(ts);
        }
        if let Some(o) = order {
            if !o.is_empty() {
                body["order"] = serde_json::json!(o);
            }
        }
        let resp = self
            .client
            .post(self.endpoint("events.get_task_log"))
            .header("Authorization", format!("Bearer {}", token))
            .header("Content-Type", "application/json")
            .body(serde_json::to_vec(&body).unwrap())
            .send()
            .await?;
        let env: ApiEnvelope<serde_json::Value> = Self::parse_json(resp).await?;
        Ok(env.data)
    }

    pub async fn get_task_plots(
        &self,
        token: &str,
        task_id: &str,
        iters: Option<u32>,
        scroll_id: Option<&str>,
        no_scroll: bool,
    ) -> Result<serde_json::Value, ClearMLError> {
        let mut body = serde_json::json!({
            "task": task_id,
            "no_scroll": no_scroll,
        });
        if let Some(i) = iters {
            body["iters"] = serde_json::json!(i);
        }
        if let Some(s) = scroll_id {
            if !s.is_empty() {
                body["scroll_id"] = serde_json::json!(s);
            }
        }
        let resp = self
            .client
            .post(self.endpoint("events.get_task_plots"))
            .header("Authorization", format!("Bearer {}", token))
            .header("Content-Type", "application/json")
            .body(serde_json::to_vec(&body).unwrap())
            .send()
            .await?;
        let env: ApiEnvelope<serde_json::Value> = Self::parse_json(resp).await?;
        Ok(env.data)
    }

    pub async fn get_scalar_metrics_and_variants(
        &self,
        token: &str,
        task_id: &str,
    ) -> Result<serde_json::Value, ClearMLError> {
        let body = serde_json::json!({ "task": task_id });
        let resp = self
            .client
            .post(self.endpoint("events.get_scalar_metrics_and_variants"))
            .header("Authorization", format!("Bearer {}", token))
            .header("Content-Type", "application/json")
            .body(serde_json::to_vec(&body).unwrap())
            .send()
            .await?;
        let env: ApiEnvelope<serde_json::Value> = Self::parse_json(resp).await?;
        Ok(env.data)
    }

    /// Scalar curves as Plotly-ready figures (same source as the web UI "Scalars" tab).
    pub async fn scalar_metrics_iter_histogram(
        &self,
        token: &str,
        task_id: &str,
        key: Option<&str>,
        samples: Option<u32>,
    ) -> Result<serde_json::Value, ClearMLError> {
        let mut body = serde_json::json!({ "task": task_id });
        if let Some(k) = key.filter(|s| !s.is_empty()) {
            body["key"] = serde_json::json!(k);
        }
        if let Some(s) = samples {
            // ClearML API caps this field (typically 6000).
            let capped = s.min(6000);
            body["samples"] = serde_json::json!(capped);
        }
        let resp = self
            .client
            .post(self.endpoint("events.scalar_metrics_iter_histogram"))
            .header("Authorization", format!("Bearer {}", token))
            .header("Content-Type", "application/json")
            .body(serde_json::to_vec(&body).unwrap())
            .send()
            .await?;
        let env: ApiEnvelope<serde_json::Value> = Self::parse_json(resp).await?;
        Ok(env.data)
    }

    /// Raw scalar points per variant (`y` + `iter` lists) — what the web Scalars UI graphs.
    pub async fn scalar_metrics_iter_raw(
        &self,
        token: &str,
        task_id: &str,
        metric: serde_json::Value,
        key: Option<&str>,
        batch_size: Option<u32>,
        scroll_id: Option<&str>,
    ) -> Result<serde_json::Value, ClearMLError> {
        let mut body = serde_json::json!({
            "task": task_id,
            "metric": metric,
        });
        if let Some(k) = key.filter(|s| !s.is_empty()) {
            body["key"] = serde_json::json!(k);
        }
        if let Some(bs) = batch_size {
            let capped = bs.min(50_000);
            body["batch_size"] = serde_json::json!(capped);
        }
        if let Some(s) = scroll_id {
            if !s.is_empty() {
                body["scroll_id"] = serde_json::json!(s);
            }
        }
        let resp = self
            .client
            .post(self.endpoint("events.scalar_metrics_iter_raw"))
            .header("Authorization", format!("Bearer {}", token))
            .header("Content-Type", "application/json")
            .body(serde_json::to_vec(&body).unwrap())
            .send()
            .await?;
        let env: ApiEnvelope<serde_json::Value> = Self::parse_json(resp).await?;
        Ok(env.data)
    }

    pub async fn get_task_metrics(
        &self,
        token: &str,
        task_ids: Vec<String>,
        event_type: Option<&str>,
    ) -> Result<serde_json::Value, ClearMLError> {
        let mut body = serde_json::json!({ "tasks": task_ids });
        if let Some(et) = event_type {
            if !et.is_empty() {
                body["event_type"] = serde_json::json!(et);
            }
        }
        let resp = self
            .client
            .post(self.endpoint("events.get_task_metrics"))
            .header("Authorization", format!("Bearer {}", token))
            .header("Content-Type", "application/json")
            .body(serde_json::to_vec(&body).unwrap())
            .send()
            .await?;
        let env: ApiEnvelope<serde_json::Value> = Self::parse_json(resp).await?;
        Ok(env.data)
    }

    pub async fn debug_images(
        &self,
        token: &str,
        metrics: Vec<serde_json::Value>,
        iters: Option<u32>,
        scroll_id: Option<&str>,
        navigate_earlier: Option<bool>,
        refresh: Option<bool>,
    ) -> Result<serde_json::Value, ClearMLError> {
        let mut body = serde_json::json!({ "metrics": metrics });
        if let Some(i) = iters {
            body["iters"] = serde_json::json!(i);
        }
        if let Some(s) = scroll_id {
            if !s.is_empty() {
                body["scroll_id"] = serde_json::json!(s);
            }
        }
        if let Some(v) = navigate_earlier {
            body["navigate_earlier"] = serde_json::json!(v);
        }
        if let Some(v) = refresh {
            body["refresh"] = serde_json::json!(v);
        }
        let resp = self
            .client
            .post(self.endpoint("events.debug_images"))
            .header("Authorization", format!("Bearer {}", token))
            .header("Content-Type", "application/json")
            .body(serde_json::to_vec(&body).unwrap())
            .send()
            .await?;
        let env: ApiEnvelope<serde_json::Value> = Self::parse_json(resp).await?;
        Ok(env.data)
    }

    pub async fn get_debug_image_sample(
        &self,
        token: &str,
        task_id: &str,
        metric: &str,
        variant: &str,
        iteration: Option<i64>,
        scroll_id: Option<&str>,
        refresh: bool,
        navigate_current_metric: bool,
    ) -> Result<serde_json::Value, ClearMLError> {
        let mut body = serde_json::json!({
            "task": task_id,
            "metric": metric,
            "variant": variant,
            "refresh": refresh,
            "navigate_current_metric": navigate_current_metric,
        });
        if let Some(it) = iteration {
            body["iteration"] = serde_json::json!(it);
        }
        if let Some(s) = scroll_id {
            body["scroll_id"] = serde_json::json!(s);
        }
        let resp = self
            .client
            .post(self.endpoint("events.get_debug_image_sample"))
            .header("Authorization", format!("Bearer {}", token))
            .header("Content-Type", "application/json")
            .body(serde_json::to_vec(&body).unwrap())
            .send()
            .await?;
        let env: ApiEnvelope<serde_json::Value> = Self::parse_json(resp).await?;
        Ok(env.data)
    }

    pub async fn next_debug_image_sample(
        &self,
        token: &str,
        task_id: &str,
        scroll_id: &str,
        navigate_earlier: Option<bool>,
        next_iteration: Option<bool>,
    ) -> Result<serde_json::Value, ClearMLError> {
        let mut body = serde_json::json!({
            "task": task_id,
            "scroll_id": scroll_id,
        });
        if let Some(v) = navigate_earlier {
            body["navigate_earlier"] = serde_json::json!(v);
        }
        if let Some(v) = next_iteration {
            body["next_iteration"] = serde_json::json!(v);
        }
        let resp = self
            .client
            .post(self.endpoint("events.next_debug_image_sample"))
            .header("Authorization", format!("Bearer {}", token))
            .header("Content-Type", "application/json")
            .body(serde_json::to_vec(&body).unwrap())
            .send()
            .await?;
        let env: ApiEnvelope<serde_json::Value> = Self::parse_json(resp).await?;
        Ok(env.data)
    }

    /// Download bytes (e.g. fileserver image) using the same Bearer session.
    pub async fn fetch_url_bearer(
        &self,
        token: &str,
        url: &str,
    ) -> Result<(Vec<u8>, Option<String>), ClearMLError> {
        let resp = self
            .client
            .get(url)
            .header("Authorization", format!("Bearer {}", token))
            .send()
            .await?;
        let status = resp.status();
        let ct = resp
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|h| h.to_str().ok())
            .map(|s| s.split(';').next().unwrap_or(s).trim().to_string());
        let bytes = resp.bytes().await.map_err(|e| ClearMLError::Http(e.to_string()))?;
        if !status.is_success() {
            return Err(ClearMLError::Api(format!(
                "HTTP {} fetching URL",
                status.as_u16()
            )));
        }
        Ok((bytes.to_vec(), ct))
    }
}
