mod clearml;
mod commands;

use commands::{
    clearml_debug_images, clearml_fetch_url_base64, clearml_get_debug_image_sample,
    clearml_get_scalar_metrics_and_variants, clearml_get_task, clearml_get_task_log,
    clearml_get_task_metrics, clearml_get_task_plots, clearml_scalar_metrics_iter_histogram,
    clearml_scalar_metrics_iter_raw,
    clearml_is_signed_in, clearml_list_projects, clearml_list_tasks, clearml_login_key,
    clearml_login_password, clearml_logout, clearml_next_debug_image_sample, clearml_resolve_users,
    delete_server, list_servers, save_server, validate_url, UserCache,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .manage(UserCache::default())
        .invoke_handler(tauri::generate_handler![
            validate_url,
            save_server,
            list_servers,
            delete_server,
            clearml_login_key,
            clearml_login_password,
            clearml_logout,
            clearml_is_signed_in,
            clearml_list_projects,
            clearml_list_tasks,
            clearml_resolve_users,
            clearml_get_task,
            clearml_get_task_log,
            clearml_get_task_plots,
            clearml_get_scalar_metrics_and_variants,
            clearml_scalar_metrics_iter_histogram,
            clearml_scalar_metrics_iter_raw,
            clearml_get_task_metrics,
            clearml_debug_images,
            clearml_get_debug_image_sample,
            clearml_next_debug_image_sample,
            clearml_fetch_url_base64,
        ])
        .setup(|_app| {
            #[cfg(debug_assertions)]
            {
                use tauri::Manager;
                if let Some(window) = _app.get_webview_window("main") {
                    window.open_devtools();
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
