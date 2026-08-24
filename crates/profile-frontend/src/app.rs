use leptos::prelude::*;
use serde_json::{json, Map, Value};
use wasm_bindgen::JsCast;

use crate::bridge::{self, LinkBlock, Person};

const WELL: &str = "w-full rounded-2xl border-0 bg-well px-4 py-3.5 text-base font-normal normal-case tracking-normal text-ink outline-none placeholder:text-mute/70 focus:bg-paper focus:ring-2 focus:ring-ink/10";
const LABEL: &str = "grid gap-2 text-sm font-medium text-mute";
const TITLE: &str = "mt-1 text-3xl font-semibold tracking-tight md:text-4xl";
const FORM: &str = "w-full max-w-xl px-10 pb-24 pt-10 md:px-24 md:pt-14";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Phrase {
    Next,
    Loading,
    Done,
    Inactive,
}

impl Phrase {
    fn as_str(self) -> &'static str {
        match self {
            Self::Next => "next",
            Self::Loading => "loading",
            Self::Done => "done",
            Self::Inactive => "inactive",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
enum Page {
    Home,
    Add,
    Show(String),
    Edit(String),
    Receive(String),
    Transfer(String),
    Missing,
}

#[allow(non_snake_case)]
pub fn App() -> impl IntoView {
    let page = RwSignal::new(read_page());
    let error = RwSignal::new(String::new());
    let busy = RwSignal::new(false);
    let connected = RwSignal::new(bridge::connected());
    let people = RwSignal::new(Vec::<Person>::new());
    let ready = RwSignal::new(false);

    Effect::new(move |_| {
        let Some(window) = web_sys::window() else {
            return;
        };
        let cb = wasm_bindgen::closure::Closure::wrap(Box::new(move |_ev: web_sys::PopStateEvent| {
            page.set(read_page());
        }) as Box<dyn FnMut(_)>);
        let _ = window.add_event_listener_with_callback("popstate", cb.as_ref().unchecked_ref());
        cb.forget();
    });

    Effect::new(move |_| {
        leptos::task::spawn_local(async move {
            match bridge::list_people().await {
                Ok(list) => people.set(list),
                Err(err) => error.set(err),
            }
            connected.set(bridge::connected());
            ready.set(true);
        });
    });

    view! {
        <header class="flex w-full flex-wrap items-center justify-between gap-2 px-4 pt-5 md:gap-4 md:px-24 md:pt-7">
            <a
                href=bridge::href("")
                class="text-lg font-semibold tracking-tight text-ink no-underline"
                on:click=move |ev| go(ev, page, Page::Home)
            >
                "Profile"
            </a>
            <div class="flex min-w-0 flex-wrap items-center justify-end gap-2">
                <PhraseButton
                    label=label_signal("Add")
                    compact=true
                    phrase=phrase_signal(Phrase::Next)
                    on_press=Callback::new(move |_| page_to(page, Page::Add))
                />
                <WalletButton connected busy error people/>
            </div>
        </header>
        <p class="w-full px-4 pt-3 text-sm text-ink md:px-24" hidden=move || error.with(String::is_empty)>
            {error}
        </p>
        {move || match page.get() {
            Page::Home => view! { <Home page people connected busy ready/> }.into_any(),
            Page::Add => view! { <Editor page people connected busy error existing=None/> }.into_any(),
            Page::Show(handle) => view! { <ProfilePage page people connected busy error ready handle/> }.into_any(),
            Page::Edit(handle) => view! { <Editor page people connected busy error existing=Some(handle)/> }.into_any(),
            Page::Receive(handle) => view! { <Receive page people connected busy error handle/> }.into_any(),
            Page::Transfer(handle) => view! { <Transfer page people connected busy error handle/> }.into_any(),
            Page::Missing => view! { <Missing/> }.into_any(),
        }}
    }
}

#[component]
fn WalletButton(
    connected: RwSignal<bool>,
    busy: RwSignal<bool>,
    error: RwSignal<String>,
    people: RwSignal<Vec<Person>>,
) -> impl IntoView {
    let phrase = Memo::new(move |_| {
        if busy.get() {
            Phrase::Loading
        } else if connected.get() {
            Phrase::Done
        } else {
            Phrase::Next
        }
    });
    let label = Memo::new(move |_| {
        if connected.get() {
            "Connected".to_string()
        } else {
            "Connect wallet".to_string()
        }
    });
    let on_press = Callback::new(move |_| {
        leptos::task::spawn_local(async move {
            if connected.get() {
                bridge::disconnect();
                connected.set(false);
                error.set(String::new());
                return;
            }
            busy.set(true);
            match bridge::connect().await {
                Ok(()) => {
                    connected.set(true);
                    error.set(String::new());
                    if let Ok(list) = bridge::list_people().await {
                        people.set(list);
                    }
                }
                Err(err) => error.set(err),
            }
            busy.set(false);
        });
    });
    view! {
        <PhraseButton
            label=Signal::derive(move || label.get())
            compact=true
            phrase=phrase
            on_press=on_press
        />
    }
}

#[component]
fn Home(
    page: RwSignal<Page>,
    people: RwSignal<Vec<Person>>,
    connected: RwSignal<bool>,
    busy: RwSignal<bool>,
    ready: RwSignal<bool>,
) -> impl IntoView {
    view! {
        <main class="mx-auto w-full max-w-3xl px-4 pb-24 pt-10 md:px-24 md:pt-14">
            <Show
                when=move || ready.get()
                fallback=|| view! { <p class="text-sm text-mute">"Loading profiles…"</p> }
            >
                <ul class="grid w-full list-none gap-1 p-0">
                    <For
                        each=move || people.get()
                        key=|person| person.handle.clone()
                        children=move |person| {
                            view! { <DirectoryRow page people connected busy person/> }
                        }
                    />
                </ul>
            </Show>
        </main>
    }
}

#[component]
fn DirectoryRow(
    page: RwSignal<Page>,
    people: RwSignal<Vec<Person>>,
    connected: RwSignal<bool>,
    busy: RwSignal<bool>,
    person: Person,
) -> impl IntoView {
    let _ = (people, busy);
    let handle = person.handle.clone();
    let owner = person.owner.clone();
    let name = person.name.clone();
    let picture = person.picture.clone();
    let mine = Memo::new({
        let handle = handle.clone();
        let owner = owner.clone();
        move |_| connected.get() && bridge::owns(&handle, &owner)
    });
    let edit_phrase = Memo::new(move |_| {
        if mine.get() {
            Phrase::Next
        } else {
            Phrase::Inactive
        }
    });
    let recv_phrase = Memo::new(move |_| {
        if connected.get() && !mine.get() {
            Phrase::Next
        } else {
            Phrase::Inactive
        }
    });
    let on_edit = Callback::new({
        let handle = handle.clone();
        move |_| {
            if mine.get() {
                page_to(page, Page::Edit(handle.clone()));
            }
        }
    });
    let on_transfer = Callback::new({
        let handle = handle.clone();
        move |_| {
            if mine.get() {
                page_to(page, Page::Transfer(handle.clone()));
            }
        }
    });
    let on_receive = Callback::new({
        let handle = handle.clone();
        move |_| {
            if connected.get() && !mine.get() {
                page_to(page, Page::Receive(handle.clone()));
            }
        }
    });
    view! {
        <li>
            <div class="directory-row">
                <a
                    href=bridge::href(&person.handle)
                    class="profile-row flex items-center gap-4 text-ink no-underline"
                    on:click=move |ev| go(ev, page, Page::Show(person.handle.clone()))
                >
                    <Avatar name=name.clone() handle=person.handle.clone() picture=picture.clone() size="size-12 text-sm"/>
                    <span class="min-w-0 grid">
                        <strong class="truncate text-base font-semibold">{name.clone()}</strong>
                        <span class="truncate text-sm text-mute">{person.display.clone()}</span>
                        <Show when=move || mine.get()>
                            <span class="owned-mark">"Owned by me"</span>
                        </Show>
                    </span>
                </a>
                <div class="directory-actions">
                    <PhraseButton label=label_signal("Edit") compact=true phrase=edit_phrase on_press=on_edit/>
                    <PhraseButton label=label_signal("Transfer") compact=true phrase=edit_phrase on_press=on_transfer/>
                    <PhraseButton label=label_signal("Receive") compact=true phrase=recv_phrase on_press=on_receive/>
                </div>
            </div>
        </li>
    }
}

fn same_handle(a: &str, b: &str) -> bool {
    a.eq_ignore_ascii_case(b)
}

#[component]
fn ProfilePage(
    page: RwSignal<Page>,
    people: RwSignal<Vec<Person>>,
    connected: RwSignal<bool>,
    busy: RwSignal<bool>,
    error: RwSignal<String>,
    ready: RwSignal<bool>,
    handle: String,
) -> impl IntoView {
    let _ = (busy, error);
    let person = {
        let handle = handle.clone();
        move || people.with(|list| list.iter().find(|p| same_handle(&p.handle, &handle)).cloned())
    };
    view! {
        {move || {
            if !ready.get() {
                return view! {
                    <main class=FORM>
                        <p class="text-sm text-mute">"Loading profile…"</p>
                    </main>
                }
                .into_any();
            }
            match person() {
            None => view! { <Missing/> }.into_any(),
            Some(person) => {
                let handle = person.handle.clone();
                let owner = person.owner.clone();
                let mine = Memo::new({
                    let handle = handle.clone();
                    let owner = owner.clone();
                    move |_| connected.get() && bridge::owns(&handle, &owner)
                });
                let edit_phrase = Memo::new(move |_| {
                    if mine.get() {
                        Phrase::Next
                    } else {
                        Phrase::Inactive
                    }
                });
                let recv_phrase = Memo::new(move |_| {
                    if connected.get() && !mine.get() {
                        Phrase::Next
                    } else {
                        Phrase::Inactive
                    }
                });
                let on_edit = Callback::new({
                    let handle = handle.clone();
                    move |_| {
                        if mine.get() {
                            page_to(page, Page::Edit(handle.clone()));
                        }
                    }
                });
                let on_transfer = Callback::new({
                    let handle = handle.clone();
                    move |_| {
                        if mine.get() {
                            page_to(page, Page::Transfer(handle.clone()));
                        }
                    }
                });
                let on_receive = Callback::new({
                    let handle = handle.clone();
                    move |_| {
                        if connected.get() && !mine.get() {
                            page_to(page, Page::Receive(handle.clone()));
                        }
                    }
                });
                let bio = person.bio.clone();
                let bio_empty = bio.is_empty();
                view! {
                    <main class="mx-auto w-full max-w-[26rem] px-6 pb-28 pt-8 text-center md:px-8">
                        <Avatar
                            name=person.name.clone()
                            handle=person.handle.clone()
                            picture=person.picture.clone()
                            size="mx-auto size-32 text-3xl md:size-36"
                            round=true
                        />
                        <h1 class="mt-6 text-2xl font-semibold tracking-tight md:text-[1.75rem]">{person.name.clone()}</h1>
                        <p class="mt-2 text-sm text-mute">{person.display.clone()}</p>
                        <p class="owned-mark mt-1.5" hidden=move || !mine.get()>"Owned by me"</p>
                        <Show when=move || !bio_empty>
                            <p class="mt-4 text-[15px] leading-relaxed text-mute">{bio.clone()}</p>
                        </Show>
                        <Socials person=person.clone()/>
                        <Blocks person=person.clone()/>
                        <div class="profile-actions">
                            <PhraseButton label=label_signal("Edit") wide=true phrase=edit_phrase on_press=on_edit/>
                            <PhraseButton label=label_signal("Transfer") wide=true phrase=edit_phrase on_press=on_transfer/>
                            <PhraseButton label=label_signal("Receive") wide=true phrase=recv_phrase on_press=on_receive/>
                        </div>
                    </main>
                }
                .into_any()
            }
            }
        }}
    }
}

#[component]
fn Editor(
    page: RwSignal<Page>,
    people: RwSignal<Vec<Person>>,
    connected: RwSignal<bool>,
    busy: RwSignal<bool>,
    error: RwSignal<String>,
    existing: Option<String>,
) -> impl IntoView {
    let person = existing.as_ref().and_then(|handle| {
        people.with_untracked(|list| list.iter().find(|p| &p.handle == handle).cloned())
    });
    let editing = existing.is_some();
    let handle = RwSignal::new(existing.clone().unwrap_or_default());
    let name = RwSignal::new(person.as_ref().map(|p| p.name.clone()).unwrap_or_default());
    let bio = RwSignal::new(person.as_ref().map(|p| p.bio.clone()).unwrap_or_default());
    let picture = RwSignal::new(person.as_ref().and_then(|p| p.picture.clone()).unwrap_or_default());
    let socials = RwSignal::new(social_map(person.as_ref()));
    let blocks = RwSignal::new(
        person
            .as_ref()
            .map(|p| p.blocks.clone())
            .unwrap_or_default(),
    );
    let mine = move || {
        existing
            .as_ref()
            .and_then(|handle| people.with(|list| list.iter().find(|p| &p.handle == handle).cloned()))
            .is_some_and(|p| connected.get() && bridge::owns(&p.handle, &p.owner))
    };
    let can_save = Memo::new(move |_| {
        if busy.get() {
            return Phrase::Loading;
        }
        if !connected.get() {
            return Phrase::Inactive;
        }
        if editing && !mine() {
            return Phrase::Inactive;
        }
        Phrase::Next
    });
    view! {
        <main class=FORM>
            <h1 class=TITLE>{editing.then_some("Edit").unwrap_or("Add")}</h1>
            <form
                class="mt-8 grid gap-5"
                on:submit=move |ev| {
                    ev.prevent_default();
                    if can_save.get() != Phrase::Next {
                        return;
                    }
                    leptos::task::spawn_local(async move {
                        busy.set(true);
                        error.set(String::new());
                        let payload = json!({
                            "handle": handle.get(),
                            "name": name.get(),
                            "bio": bio.get(),
                            "picture": picture.get(),
                            "links": {
                                "v": 1,
                                "social": socials.get(),
                                "blocks": blocks.get().into_iter().map(|b| json!({"type":"link","title": b.title, "url": b.url})).collect::<Vec<_>>(),
                            },
                            "replace": editing,
                        });
                        match bridge::publish(payload).await {
                            Ok(()) => {
                                if let Ok(list) = bridge::list_people().await {
                                    people.set(list);
                                }
                                page_to(page, Page::Show(handle.get()));
                            }
                            Err(err) => error.set(err),
                        }
                        busy.set(false);
                    });
                }
            >
                <label class=LABEL>
                    "Handle"
                    <Show
                        when=move || editing
                        fallback=move || view! {
                            <input
                                class=WELL
                                required
                                maxlength="24"
                                prop:value=move || handle.get()
                                on:input=move |ev| handle.set(event_target_value(&ev))
                            />
                        }
                    >
                        <p class="text-base font-normal text-ink">{move || handle.get()}</p>
                    </Show>
                </label>
                <label class=LABEL>
                    "Name"
                    <input
                        class=WELL
                        required
                        maxlength="64"
                        prop:value=move || name.get()
                        on:input=move |ev| name.set(event_target_value(&ev))
                    />
                </label>
                <label class=LABEL>
                    <span>"Description " <span class="font-normal">"(optional)"</span></span>
                    <textarea
                        class=format!("{WELL} min-h-24 resize-none")
                        maxlength="280"
                        rows="3"
                        prop:value=move || bio.get()
                        on:input=move |ev| bio.set(event_target_value(&ev))
                    />
                </label>
                <label class=LABEL>
                    <span>"Picture URL " <span class="font-normal">"(optional)"</span></span>
                    <input
                        class=WELL
                        type="url"
                        maxlength="256"
                        placeholder="https://"
                        prop:value=move || picture.get()
                        on:input=move |ev| picture.set(event_target_value(&ev))
                    />
                </label>
                <For
                    each=|| SOCIALS.iter().copied()
                    key=|kind| kind.0
                    children=move |(key, label, _icon)| {
                        view! {
                            <label class=LABEL>
                                <span>{label} " " <span class="font-normal">"(optional)"</span></span>
                                <input
                                    class=WELL
                                    type="url"
                                    maxlength="128"
                                    prop:value=move || socials.with(|map| map.get(key).and_then(Value::as_str).unwrap_or("").to_string())
                                    on:input=move |ev| {
                                        socials.update(|map| {
                                            let value = event_target_value(&ev);
                                            if value.is_empty() {
                                                map.remove(key);
                                            } else {
                                                map.insert(key.to_string(), Value::String(value));
                                            }
                                        });
                                    }
                                />
                            </label>
                        }
                    }
                />
                <section class="mt-2 grid gap-3">
                    <p class="text-sm font-medium text-mute">"Link cards"</p>
                    <ul class="blocks-editor">
                        <For
                            each=move || {
                                let rows = blocks.get();
                                rows.into_iter().enumerate().collect::<Vec<_>>()
                            }
                            key=|item| item.0
                            let:item
                        >
                            {
                                let (i, block) = item;
                                let title = block.title.clone();
                                let url = block.url.clone();
                                view! {
                                    <li class="block-editor-row grid gap-3 rounded-2xl bg-well p-4">
                                        <label class=LABEL>
                                            "Title"
                                            <input
                                                class=WELL
                                                maxlength="64"
                                                placeholder="Shop"
                                                prop:value=title
                                                on:input=move |ev| {
                                                    blocks.update(|rows| {
                                                        if let Some(row) = rows.get_mut(i) {
                                                            row.title = event_target_value(&ev);
                                                        }
                                                    });
                                                }
                                            />
                                        </label>
                                        <label class=LABEL>
                                            "URL"
                                            <input
                                                class=WELL
                                                type="url"
                                                maxlength="128"
                                                placeholder="https://"
                                                prop:value=url
                                                on:input=move |ev| {
                                                    blocks.update(|rows| {
                                                        if let Some(row) = rows.get_mut(i) {
                                                            row.url = event_target_value(&ev);
                                                        }
                                                    });
                                                }
                                            />
                                        </label>
                                        <div class="flex flex-wrap gap-2">
                                            <PhraseButton label=label_signal("Up") compact=true phrase=phrase_signal(Phrase::Done) on_press=Callback::new(move |_| move_block(blocks, i, -1))/>
                                            <PhraseButton label=label_signal("Down") compact=true phrase=phrase_signal(Phrase::Done) on_press=Callback::new(move |_| move_block(blocks, i, 1))/>
                                            <PhraseButton
                                                label=label_signal("Remove")
                                                compact=true
                                                phrase=phrase_signal(Phrase::Done)
                                                on_press=Callback::new(move |_| {
                                                    blocks.update(|rows| {
                                                        if i < rows.len() {
                                                            rows.remove(i);
                                                        }
                                                    });
                                                })
                                            />
                                        </div>
                                    </li>
                                }
                            }
                        </For>
                    </ul>
                    <PhraseButton
                        label=label_signal("Add link")
                        wide=true
                        phrase=phrase_signal(Phrase::Next)
                        on_press=Callback::new(move |_| {
                            blocks.update(|rows| {
                                if rows.len() < 12 {
                                    rows.push(LinkBlock::default());
                                }
                            });
                        })
                    />
                </section>
                <PhraseButton label=label_signal("Save") wide=true phrase=can_save submit=true on_press=Callback::new(|_| {})/>
            </form>
        </main>
    }
}

#[component]
fn Receive(
    page: RwSignal<Page>,
    people: RwSignal<Vec<Person>>,
    connected: RwSignal<bool>,
    busy: RwSignal<bool>,
    error: RwSignal<String>,
    handle: String,
) -> impl IntoView {
    let code = RwSignal::new(String::new());
    let copied = RwSignal::new(false);
    let pending = RwSignal::new(Option::<String>::None);
    let handle_sig = RwSignal::new(handle.clone());
    Effect::new({
        let handle = handle.clone();
        move |_| {
            if connected.get() {
                if let Ok(value) = bridge::receive_code(&handle) {
                    code.set(value);
                }
                let handle = handle.clone();
                leptos::task::spawn_local(async move {
                    pending.set(bridge::pending_offer(&handle).await.ok().flatten());
                });
            }
        }
    });
    let person = people.with_untracked(|list| list.iter().find(|p| p.handle == handle).cloned());
    let mine = person
        .as_ref()
        .is_some_and(|p| connected.get_untracked() && bridge::owns(&p.handle, &p.owner));
    let copy_phrase = Memo::new(move |_| {
        if copied.get() {
            Phrase::Done
        } else if connected.get() && !mine && !code.get().is_empty() {
            Phrase::Next
        } else {
            Phrase::Inactive
        }
    });
    let copy_label = Memo::new(move |_| {
        if copied.get() {
            "Copied".to_string()
        } else {
            "Copy".to_string()
        }
    });
    let accept_phrase = Memo::new(move |_| {
        let pending_tag = pending.get().unwrap_or_default();
        if busy.get() {
            Phrase::Loading
        } else if connected.get()
            && !mine
            && !code.get().is_empty()
            && pending_tag == code.get().trim_start_matches("0x").to_ascii_lowercase()
        {
            Phrase::Next
        } else {
            Phrase::Inactive
        }
    });
    let on_copy = Callback::new(move |_| {
        let text = code.get();
        if text.is_empty() {
            return;
        }
        leptos::task::spawn_local(async move {
            if bridge::copy_text(&text).await.is_ok() {
                copied.set(true);
            }
        });
    });
    let on_accept = Callback::new(move |_| {
        let handle = handle_sig.get();
        leptos::task::spawn_local(async move {
            busy.set(true);
            match bridge::accept_transfer(&handle).await {
                Ok(()) => {
                    if let Ok(list) = bridge::list_people().await {
                        people.set(list);
                    }
                    page_to(page, Page::Show(handle));
                }
                Err(err) => error.set(err),
            }
            busy.set(false);
        });
    });
    view! {
        <main class=FORM>
            <h1 class=TITLE>"Receive"</h1>
            <label class=format!("{LABEL} mt-8")>
                "Receive code"
                <input class=format!("{WELL} font-mono text-sm") readonly prop:value=move || code.get() placeholder="Connect wallet to see your code"/>
            </label>
            <PhraseButton label=Signal::derive(move || copy_label.get()) wide=true phrase=copy_phrase on_press=on_copy/>
            <PhraseButton label=label_signal("Accept offer") wide=true phrase=accept_phrase on_press=on_accept/>
        </main>
    }
}

#[component]
fn Transfer(
    page: RwSignal<Page>,
    people: RwSignal<Vec<Person>>,
    connected: RwSignal<bool>,
    busy: RwSignal<bool>,
    error: RwSignal<String>,
    handle: String,
) -> impl IntoView {
    let _ = page;
    let owner = RwSignal::new(String::new());
    let pending = RwSignal::new(false);
    let handle_sig = RwSignal::new(handle.clone());
    Effect::new({
        let handle = handle.clone();
        move |_| {
            let handle = handle.clone();
            leptos::task::spawn_local(async move {
                pending.set(bridge::pending_offer(&handle).await.ok().flatten().is_some());
            });
        }
    });
    let person = people.with_untracked(|list| list.iter().find(|p| p.handle == handle).cloned());
    let mine = person
        .as_ref()
        .is_some_and(|p| connected.get_untracked() && bridge::owns(&p.handle, &p.owner));
    let offer_phrase = Memo::new(move |_| {
        if busy.get() {
            Phrase::Loading
        } else if connected.get() && mine {
            Phrase::Next
        } else {
            Phrase::Inactive
        }
    });
    let cancel_phrase = Memo::new(move |_| {
        if busy.get() {
            Phrase::Loading
        } else if connected.get() && mine && pending.get() {
            Phrase::Next
        } else {
            Phrase::Inactive
        }
    });
    let on_cancel = Callback::new(move |_| {
        let handle = handle_sig.get();
        leptos::task::spawn_local(async move {
            busy.set(true);
            match bridge::cancel_offer(&handle).await {
                Ok(()) => pending.set(false),
                Err(err) => error.set(err),
            }
            busy.set(false);
        });
    });
    view! {
        <main class=FORM>
            <h1 class=TITLE>"Transfer"</h1>
            <form
                class="mt-8 grid gap-5"
                on:submit=move |ev| {
                    ev.prevent_default();
                    if !mine || busy.get() {
                        return;
                    }
                    let handle = handle_sig.get();
                    leptos::task::spawn_local(async move {
                        busy.set(true);
                        match bridge::offer_transfer(&handle, &owner.get()).await {
                            Ok(()) => {
                                pending.set(true);
                                error.set(String::new());
                            }
                            Err(err) => error.set(err),
                        }
                        busy.set(false);
                    });
                }
            >
                <label class=LABEL>
                    "Receive code"
                    <input
                        class=WELL
                        required
                        minlength="64"
                        maxlength="66"
                        placeholder="64 hex characters"
                        prop:value=move || owner.get()
                        on:input=move |ev| owner.set(event_target_value(&ev))
                    />
                </label>
                <PhraseButton label=label_signal("Offer") wide=true submit=true phrase=offer_phrase on_press=Callback::new(|_| {})/>
            </form>
            <PhraseButton label=label_signal("Cancel offer") wide=true phrase=cancel_phrase on_press=on_cancel/>
        </main>
    }
}

#[component]
fn Missing() -> impl IntoView {
    view! {
        <main class=FORM>
            <h1 class=TITLE>"No profile"</h1>
        </main>
    }
}

#[component]
fn Avatar(name: String, handle: String, picture: Option<String>, size: &'static str, #[prop(optional)] round: bool) -> impl IntoView {
    let src = picture.filter(|url| url.starts_with("https://"));
    let mark = initials(&name, &handle);
    let class = if round {
        format!("{size} rounded-full object-cover")
    } else {
        format!("grid {size} place-items-center rounded-full bg-well font-semibold")
    };
    match src {
        Some(src) => view! { <img src=src alt="" class=class referrerpolicy="no-referrer"/> }.into_any(),
        None => view! { <span class=class aria-hidden="true">{mark}</span> }.into_any(),
    }
}

#[component]
fn Socials(person: Person) -> impl IntoView {
    let cards: Vec<_> = SOCIALS
        .iter()
        .filter_map(|(key, label, icon)| {
            person
                .socials
                .get(*key)
                .and_then(Value::as_str)
                .filter(|url| url.starts_with("https://"))
                .map(|url| (*label, *icon, url.to_string()))
        })
        .collect();
    let cards = StoredValue::new(cards);
    view! {
        <ul class="mt-8 grid list-none gap-3 p-0" hidden=move || cards.get_value().is_empty()>
            <For
                each=move || cards.get_value()
                key=|card| card.0
                children=|(label, icon, url)| {
                    view! {
                        <li>
                            <a class="social-card" href=url rel="noopener noreferrer" target="_blank">
                                {(!icon.is_empty()).then(|| view! {
                                    <img class="social-icon" src=icon_url(icon) alt="" width="20" height="20" aria-hidden="true"/>
                                })}
                                <span>{label}</span>
                            </a>
                        </li>
                    }
                }
            />
        </ul>
    }
}

#[component]
fn Blocks(person: Person) -> impl IntoView {
    let cards: Vec<_> = person
        .blocks
        .into_iter()
        .filter(|b| b.url.starts_with("https://") && !b.title.trim().is_empty())
        .collect();
    let cards = StoredValue::new(cards);
    view! {
        <ul class="block-stack" hidden=move || cards.get_value().is_empty()>
            <For
                each=move || cards.get_value()
                key=|b| b.title.clone()
                children=|block| {
                    view! {
                        <li>
                            <a class="block-card" href=block.url rel="noopener noreferrer" target="_blank">
                                <span class="block-card-title">{block.title}</span>
                            </a>
                        </li>
                    }
                }
            />
        </ul>
    }
}

fn phrase_signal(phrase: Phrase) -> Signal<Phrase> {
    Signal::derive(move || phrase)
}

fn label_signal(label: impl Into<String>) -> Signal<String> {
    let label = label.into();
    Signal::derive(move || label.clone())
}

#[component]
fn PhraseButton(
    #[prop(into)] label: Signal<String>,
    #[prop(into)] phrase: Signal<Phrase>,
    on_press: Callback<()>,
    #[prop(optional)] compact: bool,
    #[prop(optional)] wide: bool,
    #[prop(optional)] submit: bool,
) -> impl IntoView {
    let size = if compact {
        "phrase-compact"
    } else if wide {
        "phrase-wide"
    } else {
        "phrase-card"
    };
    view! {
        <button
            type=if submit { "submit" } else { "button" }
            class=move || {
                let kind = phrase.get().as_str();
                format!("phrase {size} phrase-{kind}")
            }
            data-phrase=move || phrase.get().as_str()
            disabled=move || matches!(phrase.get(), Phrase::Inactive | Phrase::Loading)
            on:click=move |_| on_press.run(())
        >
            {move || label.get()}
        </button>
    }
}

const SOCIALS: &[(&str, &str, &str)] = &[
    ("bluesky", "Bluesky", "bluesky"),
    ("discord", "Discord", "discord"),
    ("facebook", "Facebook", "facebook"),
    ("github", "GitHub", "github"),
    ("instagram", "Instagram", "instagram"),
    ("linkedin", "LinkedIn", "linkedin"),
    ("mastodon", "Mastodon", "mastodon"),
    ("medium", "Medium", "medium"),
    ("patreon", "Patreon", "patreon"),
    ("pinterest", "Pinterest", "pinterest"),
    ("reddit", "Reddit", "reddit"),
    ("snapchat", "Snapchat", "snapchat"),
    ("soundcloud", "SoundCloud", "soundcloud"),
    ("spotify", "Spotify", "spotify"),
    ("substack", "Substack", "substack"),
    ("telegram", "Telegram", "telegram"),
    ("threads", "Threads", "threads"),
    ("tiktok", "TikTok", "tiktok"),
    ("twitch", "Twitch", "twitch"),
    ("twitter", "X", "x"),
    ("website", "Website", ""),
    ("whatsapp", "WhatsApp", "whatsapp"),
    ("youtube", "YouTube", "youtube"),
];

fn social_map(person: Option<&Person>) -> Map<String, Value> {
    person.map(|p| p.socials.clone()).unwrap_or_default()
}

fn icon_url(slug: &str) -> String {
    format!("https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/{slug}.svg")
}

fn initials(name: &str, handle: &str) -> String {
    let parts: Vec<_> = name.split_whitespace().collect();
    if parts.len() >= 2 {
        format!("{}{}", first(parts[0]), first(parts[1]))
    } else if let Some(part) = parts.first() {
        first(part).to_string()
    } else {
        handle.chars().next().unwrap_or('?').to_ascii_uppercase().to_string()
    }
}

fn first(text: &str) -> char {
    text.chars().next().unwrap_or('?').to_ascii_uppercase()
}

fn move_block(blocks: RwSignal<Vec<LinkBlock>>, index: usize, delta: i32) {
    blocks.update(|rows| {
        let next = index as i32 + delta;
        if next < 0 || next as usize >= rows.len() {
            return;
        }
        rows.swap(index, next as usize);
    });
}

fn read_page() -> Page {
    let Some(window) = web_sys::window() else {
        return Page::Home;
    };
    let path = window.location().pathname().unwrap_or_default();
    let base = bridge::base().trim_end_matches('/').to_string();
    let rest = path
        .strip_prefix(&base)
        .unwrap_or(&path)
        .trim_matches('/')
        .to_ascii_lowercase();
    if rest.is_empty() {
        return Page::Home;
    }
    if rest == "add" {
        return Page::Add;
    }
    if let Some(handle) = rest.strip_prefix("edit/") {
        return Page::Edit(handle.into());
    }
    if let Some(handle) = rest.strip_prefix("receive/") {
        return Page::Receive(handle.into());
    }
    if let Some(handle) = rest.strip_prefix("transfer/") {
        return Page::Transfer(handle.into());
    }
    if rest.contains('/') {
        Page::Missing
    } else {
        Page::Show(rest)
    }
}

fn page_to(page: RwSignal<Page>, next: Page) {
    let path = match &next {
        Page::Home => String::new(),
        Page::Add => "add".into(),
        Page::Show(handle) => handle.clone(),
        Page::Edit(handle) => format!("edit/{handle}"),
        Page::Receive(handle) => format!("receive/{handle}"),
        Page::Transfer(handle) => format!("transfer/{handle}"),
        Page::Missing => String::new(),
    };
    if let Some(window) = web_sys::window() {
        if let Ok(history) = window.history() {
            let _ = history.push_state_with_url(
                &wasm_bindgen::JsValue::NULL,
                "",
                Some(&bridge::href(&path)),
            );
        }
    }
    page.set(next);
}

fn go(ev: leptos::ev::MouseEvent, page: RwSignal<Page>, next: Page) {
    ev.prevent_default();
    page_to(page, next);
}

fn event_target_value(ev: &leptos::ev::Event) -> String {
    leptos::prelude::event_target_value(ev)
}
