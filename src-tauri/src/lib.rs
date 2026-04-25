mod commands;

use commands::{delete_server, list_servers, save_server, validate_url};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::default().build())
        .invoke_handler(tauri::generate_handler![
            validate_url,
            save_server,
            list_servers,
            delete_server,
        ])
        .on_page_load(|webview, payload| {
            if let tauri::webview::PageLoadEvent::Finished = payload.event() {
                let url_str = payload.url().to_string();
                let is_app = url_str.starts_with("tauri://")
                    || url_str.starts_with("http://127.0.0.1:1420")
                    || url_str.starts_with("http://localhost:1420");

                if !is_app {
                    let return_url = if cfg!(debug_assertions) {
                        "http://127.0.0.1:1420/"
                    } else {
                        "tauri://localhost/"
                    };
                    let script = format!(
                        r#"(function(){{
  if(document.getElementById('_ocml_home'))return;
  var s=document.createElement('style');
  s.textContent='#_ocml_home{{position:fixed;bottom:calc(env(safe-area-inset-bottom,0px) + 16px);left:calc(env(safe-area-inset-left,0px) + 16px);z-index:2147483647;font-family:-apple-system,BlinkMacSystemFont,sans-serif;}}#_ocml_btn{{padding:10px 20px;background:rgba(56,74,255,0.92);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);color:#fff;border-radius:24px;font-size:13px;font-weight:600;cursor:pointer;box-shadow:0 2px 16px rgba(0,0,0,0.2);user-select:none;-webkit-user-select:none;transition:background 0.15s,transform 0.1s;-webkit-tap-highlight-color:transparent;}}#_ocml_btn:active{{transform:scale(0.95);}}@media(max-width:480px){{#_ocml_home{{bottom:calc(env(safe-area-inset-bottom,0px) + 12px);left:calc(env(safe-area-inset-left,0px) + 12px);}}#_ocml_btn{{padding:8px 16px;font-size:12px;}}}}@media(max-height:500px) and (orientation:landscape){{#_ocml_home{{bottom:auto;top:calc(env(safe-area-inset-top,0px) + 8px);left:calc(env(safe-area-inset-left,0px) + 8px);}}#_ocml_btn{{padding:6px 14px;font-size:11px;}}}}';
  document.head.appendChild(s);
  var c=document.createElement('div');
  c.id='_ocml_home';
  var btn=document.createElement('div');
  btn.id='_ocml_btn';
  btn.textContent='\u2190 Servers';
  btn.onmouseenter=function(){{btn.style.background='rgba(42,59,224,0.95)'}};
  btn.onmouseleave=function(){{btn.style.background='rgba(56,74,255,0.92)'}};
  btn.onclick=function(){{window.location.href='{return_url}'}};
  c.appendChild(btn);
  document.body.appendChild(c);
}})()"#,
                        return_url = return_url
                    );
                    let _ = webview.eval(&script);
                }
            }
        })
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
