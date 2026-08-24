use wasm_bindgen::JsCast;
use wasm_bindgen::prelude::*;

#[wasm_bindgen(start)]
pub fn start() {
    console_error_panic_hook::set_once();
    let Some(root) = leptos::prelude::document().get_element_by_id("app") else {
        // Setup mode ships without #app / directory wasm; ignore if this binary is loaded anyway.
        return;
    };
    leptos::mount::mount_to(root.unchecked_into(), crate::app::App).forget();
}
