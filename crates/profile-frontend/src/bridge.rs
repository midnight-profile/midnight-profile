use serde::{Deserialize, Serialize};
use serde_json::Value;
use wasm_bindgen::JsCast;
use wasm_bindgen::JsValue;
use wasm_bindgen_futures::JsFuture;

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct Person {
    pub handle: String,
    #[serde(default)]
    pub display: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub bio: String,
    pub picture: Option<String>,
    #[serde(default)]
    pub socials: serde_json::Map<String, Value>,
    #[serde(default)]
    pub blocks: Vec<LinkBlock>,
    #[serde(default)]
    pub owner: String,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct LinkBlock {
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub url: String,
}

pub async fn wait_ready() -> Result<(), String> {
    for _ in 0..200 {
        if api().is_ok() {
            return Ok(());
        }
        gloo_timers::future::TimeoutFuture::new(50).await;
    }
    Err("Wallet adapter is still loading. Wait a moment and try again.".into())
}

pub async fn list_people() -> Result<Vec<Person>, String> {
    wait_ready().await?;
    let cfg = config()?;
    let value = call_async("listPeople", &[cfg]).await?;
    serde_wasm_bindgen::from_value(value).map_err(|err| err.to_string())
}

pub async fn connect() -> Result<(), String> {
    wait_ready().await?;
    let cfg = config()?;
    let network = js_sys::Reflect::get(&cfg, &"network".into()).map_err(error_text)?;
    call_async("connect", &[network]).await?;
    Ok(())
}

pub fn disconnect() {
    let _ = call0("disconnect");
}

pub fn connected() -> bool {
    call0("currentSession")
        .ok()
        .is_some_and(|value: JsValue| !value.is_null() && !value.is_undefined())
}

pub fn owns(handle: &str, owner: &str) -> bool {
    let Ok(api) = api() else { return false };
    let Ok(func) = func(&api, "ownsHandle") else { return false };
    func.call2(&api, &handle.into(), &owner.into())
        .ok()
        .and_then(|value| value.as_bool())
        .unwrap_or(false)
}

pub fn receive_code(handle: &str) -> Result<String, String> {
    let api = api()?;
    let func = func(&api, "receiveCode")?;
    let value = func.call1(&api, &handle.into()).map_err(error_text)?;
    value.as_string().ok_or_else(|| "Could not make a receive code.".into())
}

pub async fn publish(payload: Value) -> Result<(), String> {
    wait_ready().await?;
    let cfg = config()?;
    let mut payload = payload;
    payload.as_object_mut().ok_or("publish payload")?.insert("config".into(), js_to_json(&cfg)?);
    call_async("publish", &[js_sys::JSON::parse(&payload.to_string()).map_err(error_text)?]).await?;
    Ok(())
}

pub async fn offer_transfer(handle: &str, owner: &str) -> Result<(), String> {
    wait_ready().await?;
    let cfg = config()?;
    let body = js_sys::Object::new();
    js_sys::Reflect::set(&body, &"handle".into(), &handle.into()).map_err(error_text)?;
    js_sys::Reflect::set(&body, &"owner".into(), &owner.into()).map_err(error_text)?;
    js_sys::Reflect::set(&body, &"config".into(), &cfg).map_err(error_text)?;
    call_async("offerTransfer", &[body.into()]).await?;
    Ok(())
}

pub async fn cancel_offer(handle: &str) -> Result<(), String> {
    wait_ready().await?;
    let cfg = config()?;
    let body = js_sys::Object::new();
    js_sys::Reflect::set(&body, &"handle".into(), &handle.into()).map_err(error_text)?;
    js_sys::Reflect::set(&body, &"config".into(), &cfg).map_err(error_text)?;
    call_async("cancelOffer", &[body.into()]).await?;
    Ok(())
}

pub async fn accept_transfer(handle: &str) -> Result<(), String> {
    wait_ready().await?;
    let cfg = config()?;
    let body = js_sys::Object::new();
    js_sys::Reflect::set(&body, &"handle".into(), &handle.into()).map_err(error_text)?;
    js_sys::Reflect::set(&body, &"config".into(), &cfg).map_err(error_text)?;
    call_async("acceptTransfer", &[body.into()]).await?;
    Ok(())
}

pub async fn pending_offer(handle: &str) -> Result<Option<String>, String> {
    wait_ready().await?;
    let cfg = config()?;
    let body = js_sys::Object::new();
    js_sys::Reflect::set(&body, &"handle".into(), &handle.into()).map_err(error_text)?;
    js_sys::Reflect::set(&body, &"config".into(), &cfg).map_err(error_text)?;
    let value: JsValue = call_async("pendingOffer", &[body.into()]).await?;
    if value.is_null() || value.is_undefined() {
        return Ok(None);
    }
    Ok(value.as_string().map(|text| text.trim_start_matches("0x").to_ascii_lowercase()))
}

pub async fn copy_text(text: &str) -> Result<(), String> {
    let window = web_sys::window().ok_or("no window")?;
    JsFuture::from(window.navigator().clipboard().write_text(text))
        .await
        .map_err(error_text)?;
    Ok(())
}

pub fn base() -> String {
    let mut base = web_sys::window()
        .and_then(|window| js_sys::Reflect::get(&window, &"__PROFILE_BASE__".into()).ok())
        .and_then(|value| value.as_string())
        .unwrap_or_else(|| "/".into());
    if !base.ends_with('/') {
        base.push('/');
    }
    base
}

pub fn href(path: &str) -> String {
    let path = path.trim_start_matches('/');
    format!("{}{path}", base())
}

fn config() -> Result<JsValue, String> {
    let document = web_sys::window().ok_or("no window")?.document().ok_or("no document")?;
    let el = document.get_element_by_id("profile-config").ok_or("missing profile-config")?;
    js_sys::JSON::parse(&el.text_content().unwrap_or_default()).map_err(error_text)
}

fn js_to_json(value: &JsValue) -> Result<Value, String> {
    let text = js_sys::JSON::stringify(value).map_err(error_text)?;
    serde_json::from_str(&String::from(text)).map_err(|err| err.to_string())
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
    js_sys::Reflect::get(api, &name.into())
        .map_err(error_text)?
        .dyn_into()
        .map_err(|_| format!("{name} missing"))
}

fn call0(name: &str) -> Result<JsValue, String> {
    let api = api()?;
    func(&api, name)?.call0(&api).map_err(error_text)
}

async fn call_async(name: &str, args: &[JsValue]) -> Result<JsValue, String> {
    let api = api()?;
    let func = func(&api, name)?;
    let result = match args {
        [] => func.call0(&api),
        [a] => func.call1(&api, a),
        [a, b] => func.call2(&api, a, b),
        [a, b, c] => func.call3(&api, a, b, c),
        _ => return Err("too many arguments".into()),
    }
    .map_err(error_text)?;
    let promise: js_sys::Promise = result.dyn_into().map_err(error_text)?;
    JsFuture::from(promise).await.map_err(error_text)
}

fn error_text(err: impl Into<JsValue>) -> String {
    let value = err.into();
    if let Ok(api) = api() {
        if let Ok(func) = func(&api, "formatError") {
            if let Ok(formatted) = func.call1(&api, &value) {
                if let Some(text) = formatted.as_string() {
                    if !text.is_empty() && text != "[object Object]" {
                        return text;
                    }
                }
            }
        }
    }
    value.as_string().filter(|text: &String| !text.is_empty()).unwrap_or_else(|| "Something went wrong.".into())
}
