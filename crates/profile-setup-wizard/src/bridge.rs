use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::JsFuture;

pub fn disconnect() {
    let _ = call0("disconnect");
}

pub async fn connect() -> Result<(), String> {
    let cfg = config().await?;
    let network = js_sys::Reflect::get(&cfg, &"network".into()).map_err(error_text)?;
    let api = api()?;
    let f = func(&api, "connect")?;
    let promise = f.call1(&api, &network).map_err(error_text)?;
    let promise: js_sys::Promise = promise.dyn_into().map_err(error_text)?;
    JsFuture::from(promise).await.map_err(error_text)?;
    Ok(())
}

pub async fn deploy() -> Result<String, String> {
    let cfg = config().await?;
    let api = api()?;
    let f = func(&api, "deploy")?;
    let promise = f.call1(&api, &cfg).map_err(error_text)?;
    let promise: js_sys::Promise = promise.dyn_into().map_err(error_text)?;
    let value = JsFuture::from(promise).await.map_err(error_text)?;
    value.as_string().ok_or_else(|| "deploy returned no address".into())
}

pub async fn copy_text(text: &str) -> Result<(), String> {
    let window = web_sys::window().ok_or("no window")?;
    let clipboard = window.navigator().clipboard();
    JsFuture::from(clipboard.write_text(text))
        .await
        .map_err(error_text)?;
    Ok(())
}

async fn config() -> Result<JsValue, String> {
    let window = web_sys::window().ok_or("no window")?;
    let document = window.document().ok_or("no document")?;
    let el = document
        .get_element_by_id("profile-config")
        .ok_or("missing #profile-config")?;
    let text = el.text_content().unwrap_or_default();
    if text.trim().is_empty() {
        return Err("empty #profile-config".into());
    }
    js_sys::JSON::parse(&text).map_err(error_text)
}

fn api() -> Result<JsValue, String> {
    let window = web_sys::window().ok_or("no window")?;
    let value = js_sys::Reflect::get(&window, &"MidnightProfile".into()).map_err(error_text)?;
    if value.is_undefined() || value.is_null() || !value.is_object() {
        return Err("Wallet adapter is still loading. Wait a moment and try again.".into());
    }
    Ok(value)
}

fn func(api: &JsValue, name: &str) -> Result<js_sys::Function, String> {
    if !api.is_object() {
        return Err(format!("{name} missing"));
    }
    js_sys::Reflect::get(api, &name.into())
        .map_err(error_text)?
        .dyn_into()
        .map_err(|_| format!("{name} missing"))
}

fn call0(name: &str) -> Result<JsValue, String> {
    let api = api()?;
    func(&api, name)?.call0(&api).map_err(error_text)
}

fn error_text(err: impl Into<JsValue>) -> String {
    let value = err.into();
    if let Some(window) = web_sys::window() {
        if let Ok(api) = js_sys::Reflect::get(&window, &"MidnightProfile".into()) {
            if let Ok(func) = js_sys::Reflect::get(&api, &"formatError".into()) {
                if let Ok(func) = func.dyn_into::<js_sys::Function>() {
                    if let Ok(formatted) = func.call1(&api, &value) {
                        if let Some(text) = formatted.as_string() {
                            if !text.is_empty() && text != "[object Object]" {
                                return text;
                            }
                        }
                    }
                }
            }
        }
    }
    let mut parts = Vec::new();
    let mut current = Some(value);
    for _ in 0..6 {
        let Some(value) = current else { break };
        if let Some(text) = value.as_string() {
            if !text.is_empty() && !parts.iter().any(|p| p == &text) {
                parts.push(text);
            }
            break;
        }
        if !value.is_object() {
            break;
        }
        if let Ok(message) = js_sys::Reflect::get(&value, &"message".into()) {
            if let Some(text) = message.as_string() {
                if !text.is_empty() && !parts.iter().any(|p| p == &text) {
                    parts.push(text);
                }
            }
        }
        current = js_sys::Reflect::get(&value, &"cause".into())
            .ok()
            .filter(|cause| !cause.is_null() && !cause.is_undefined());
    }
    if parts.is_empty() {
        "Something went wrong.".into()
    } else {
        parts.join(" — ")
    }
}
