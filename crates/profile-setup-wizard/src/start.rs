use wasm_bindgen::prelude::*;

#[wasm_bindgen(start)]
pub fn start() {
    crate::ui::hydrate();
}
