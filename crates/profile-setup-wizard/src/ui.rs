use leptos::prelude::*;

use crate::{Labels, Pair, Phrase, Wizard};

const CONNECT: usize = 0;
const DEPLOY: usize = 1;
const COPY: usize = 2;

pub fn hydrate() {
    use wasm_bindgen::JsCast;

    console_error_panic_hook::set_once();
    let document = leptos::prelude::document();
    let Some(root) = document.get_element_by_id("profile-setup-wizard") else {
        web_sys::console::error_1(&"profile-setup-wizard: missing #profile-setup-wizard mount point".into());
        return;
    };
    let Some(json) = document
        .get_element_by_id("profile-setup-wizard-labels")
        .and_then(|el| el.text_content())
    else {
        web_sys::console::error_1(&"profile-setup-wizard: missing #profile-setup-wizard-labels".into());
        return;
    };
    let labels: Labels = match serde_json::from_str(&json) {
        Ok(labels) => labels,
        Err(err) => {
            web_sys::console::error_1(&format!("profile-setup-wizard: bad labels JSON: {err}").into());
            return;
        }
    };
    root.set_inner_html("");
    leptos::mount::mount_to(root.unchecked_into(), move || {
        view! { <Setup labels=labels/> }
    })
    .forget();
    if let Some(window) = web_sys::window() {
        let _ = js_sys::Reflect::set(
            &window,
            &"__profileSetupWizardReady".into(),
            &wasm_bindgen::JsValue::TRUE,
        );
    }
}

#[component]
fn Setup(labels: Labels) -> impl IntoView {
    let wizard = RwSignal::new(Wizard::new(3));
    let address = RwSignal::new(String::new());
    let error = RwSignal::new(String::new());

    let connect = Memo::new(move |_| wizard.with(|w| w.phrase(CONNECT)));
    let deploy = Memo::new(move |_| wizard.with(|w| w.phrase(DEPLOY)));
    let copy = Memo::new(move |_| wizard.with(|w| w.phrase(COPY)));

    let connect_pair = labels.connect.clone();
    let deploy_pair = labels.deploy.clone();
    let copy_pair = labels.copy.clone();
    let address_label = labels.address.clone();
    let brand = labels.brand.clone();
    let heading = labels.heading.clone();

    view! {
        <header class="flex w-full items-center justify-between gap-4 px-10 pt-5 md:px-24 md:pt-7">
            <span class="text-lg font-semibold tracking-tight text-ink">{brand}</span>
            <PhraseButton
                state=connect
                pair=connect_pair.clone()
                compact=true
                on_press=Callback::new(move |_| press_connect(wizard, address, error))
            />
        </header>
        <p
            id="wallet-error"
            class="w-full px-10 pt-3 text-sm text-ink md:px-24"
            hidden=move || error.with(String::is_empty)
        >
            {error}
        </p>
        <main class="w-full max-w-xl px-10 pb-24 pt-10 md:px-24 md:pt-14">
            <h1 class="mt-1 text-3xl font-semibold tracking-tight md:text-4xl">{heading}</h1>
            <div class="mt-8 grid gap-4">
                <PhraseButton
                    state=connect
                    pair=connect_pair
                    compact=false
                    on_press=Callback::new(move |_| press_connect(wizard, address, error))
                />
                <PhraseButton
                    state=deploy
                    pair=deploy_pair
                    compact=false
                    on_press=Callback::new(move |_| press_deploy(wizard, address, error))
                />
            </div>
            <div class="mt-8 grid gap-3">
                <label class="grid gap-2 text-sm font-medium text-mute">
                    {address_label}
                    <input
                        id="contract-address"
                        class="w-full rounded-2xl border-0 bg-well px-4 py-3.5 font-mono text-sm font-normal text-ink outline-none"
                        readonly
                        prop:value=move || address.get()
                        spellcheck="false"
                    />
                </label>
                <PhraseButton
                    state=copy
                    pair=copy_pair
                    compact=false
                    on_press=Callback::new(move |_| press_copy(wizard, address, error))
                />
            </div>
        </main>
    }
}

#[component]
fn PhraseButton(
    state: Memo<Phrase>,
    pair: Pair,
    compact: bool,
    on_press: Callback<()>,
) -> impl IntoView {
    let idle = pair.idle;
    let done = pair.done;
    view! {
        <button
            type="button"
            class=move || {
                let size = if compact { "phrase-compact" } else { "phrase-wide" };
                format!("phrase {size} phrase-{}", state.get().as_str())
            }
            disabled=move || state.get().disabled()
            data-phrase=move || state.get().as_str()
            aria-pressed=move || (state.get() == Phrase::Done).to_string()
            data-busy=move || (state.get() == Phrase::Loading).then_some("true")
            on:click=move |_| on_press.run(())
        >
            {move || {
                if state.get() == Phrase::Done {
                    done.clone()
                } else {
                    idle.clone()
                }
            }}
        </button>
    }
}

fn press_connect(
    wizard: RwSignal<Wizard>,
    address: RwSignal<String>,
    error: RwSignal<String>,
) {
    match wizard.with(|w| w.phrase(CONNECT)) {
        Phrase::Done => {
            crate::bridge::disconnect();
            let keep_deploy = !address.get().is_empty();
            wizard.update(|w| {
                w.reopen(CONNECT);
                if !keep_deploy {
                    w.reopen(DEPLOY);
                    w.reopen(COPY);
                }
            });
            error.set(String::new());
        }
        Phrase::Next => {
            if !wizard.try_update(|w| w.start(CONNECT)).unwrap_or(false) {
                return;
            }
            error.set(String::new());
            spawn(async move {
                match connect().await {
                    Ok(()) => wizard.update(|w| w.finish(CONNECT)),
                    Err(text) => {
                        wizard.update(|w| w.abort(CONNECT));
                        error.set(text);
                    }
                }
            });
        }
        _ => {}
    }
}

fn press_deploy(
    wizard: RwSignal<Wizard>,
    address: RwSignal<String>,
    error: RwSignal<String>,
) {
    if !wizard.try_update(|w| w.start(DEPLOY)).unwrap_or(false) {
        return;
    }
    error.set(String::new());
    spawn(async move {
        match deploy().await {
            Ok(value) => {
                address.set(value);
                wizard.update(|w| w.finish(DEPLOY));
            }
            Err(text) => {
                wizard.update(|w| w.abort(DEPLOY));
                error.set(text);
            }
        }
    });
}

fn press_copy(wizard: RwSignal<Wizard>, address: RwSignal<String>, error: RwSignal<String>) {
    let value = address.get();
    if value.is_empty() {
        return;
    }
    let was_next = wizard.with(|w| w.phrase(COPY) == Phrase::Next);
    if was_next {
        wizard.update(|w| {
            let _ = w.start(COPY);
        });
    }
    spawn(async move {
        match copy_text(&value).await {
            Ok(()) => {
                if was_next {
                    wizard.update(|w| w.finish(COPY));
                }
                error.set(String::new());
            }
            Err(text) => {
                if was_next {
                    wizard.update(|w| w.abort(COPY));
                }
                error.set(text);
            }
        }
    });
}

fn spawn(fut: impl std::future::Future<Output = ()> + 'static) {
    wasm_bindgen_futures::spawn_local(fut);
}

async fn connect() -> Result<(), String> {
    crate::bridge::connect().await
}

async fn deploy() -> Result<String, String> {
    crate::bridge::deploy().await
}

async fn copy_text(text: &str) -> Result<(), String> {
    crate::bridge::copy_text(text).await
}
