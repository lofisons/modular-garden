// SPDX-License-Identifier: GPL-3.0-only
//! The shelf over the instrument: which agent is playing, what comes next,
//! and the way back to one's own hands.
use crate::{
    app::*,
    frame::pick_in,
    kit::*,
    parts::*,
    prints,
    session::Session,
};
use garden_agents::deck::{Entry, bar_of};
use rune::{El, TextStyle, el, row, text};

/// What the window has to know of the agents' deck.
#[derive(Clone, Default)]
pub struct Desk {
    pub open: bool,
    pub who: Option<String>,
    queue: Vec<String>,
    plans: Vec<(i64, String)>,
    pub log: Vec<Entry>,
    bar: i64,
    door: String,
    working: bool,
}
impl Desk {
    pub fn of(g: &Session) -> Self {
        let (door, working) = match &g.door {
            Ok(url) => (url.clone(), true),
            Err(e) => (e.clone(), false),
        };
        let Some(d) = &g.deck else { return Self { door, working, ..Self::default() } };
        let ops = |p: &garden_agents::deck::Plan| p.actions.iter().map(|a| a.op.as_str()).collect::<Vec<_>>().join(" · ");
        Self {
            open: d.open,
            who: d.on_air.as_ref().map(|s| s.dj.clone()),
            queue: d.queue.iter().map(|s| s.dj.clone()).collect(),
            plans: d.plans.iter().take(4).map(|p| (p.bar, ops(p))).collect(),
            log: d.log[d.log.len().saturating_sub(24)..].to_vec(),
            bar: bar_of(g),
            door,
            working,
        }
    }
}
pub fn view(s: &Studio, k: Kit, w: f32) -> (El, f32) {
    let d = &s.g.desk;
    let on = d.open && d.who.is_some();
    let who = match &d.who {
        _ if !d.open => "El jardín es tuyo",
        Some(dj) => dj,
        None => "Nadie en los platos",
    };
    let lamp = el().size(9., 9.).radius(4.5).fill(if on { k.band(0) } else { white(0.14) });
    let lamp = if on { lamp.box_shadow(rune::Shadow { blur: 8., color: k.band(0).alpha(0.8), ..Default::default() }) } else { lamp };
    let mut line = row().size(w - 28., 48.).gap(11.).items_center().child(lamp).child(words(who.to_owned(), 14., 580., k.ink).truncate().key("who"));
    if !d.queue.is_empty() {
        line = line.child(words(format!("En la fila · {}", d.queue.join(", ")), 12.5, 440., k.muted).truncate().shrink())
    }
    line = line.child(el().grow(1.));
    if d.working {
        let url = d.door.clone();
        line = line
            .child(words("Puerta MCP", 12.5, 440., k.muted))
            .child(text(d.door.clone()).font(TextStyle::new(11.5, 460.).family(FIGURES)).color(k.ink))
            .child(k.push("door-copy", "", "Copiar", Look::Quiet, false, move |s, tx| {
                tx.copy(url.clone());
                s.say("Dirección copiada. Pégala en tu agente.")
            }))
    } else {
        line = line.child(words(d.door.clone(), 12.5, 440., k.caution).truncate().shrink())
    }
    if on {
        line = line.child(k.push("dismiss", "", "Bajar de los platos", Look::Plain, false, |s, _| s.with(|g| g.dismiss())))
    }
    let open = d.open;
    line = line.child(k.push("lend", "", if open { "Tomar el control" } else { "Devolver a los agentes" }, if open { Look::Plain } else { Look::Lit }, false, move |s, _| s.with(|g| g.lend(!open))));
    if d.open && d.who.is_none() {
        line = line.child(k.push("carols", "", "Caja de música", Look::Plain, false, |s, _| s.with(|g| g.carol())))
    }
    let ids: Vec<&str> = prints::palettes().map(|p| p.id).chain([prints::OWN]).collect();
    line = line
        .child(pick_in(k, "palette", "", "Colores al aire", prints::called(&s.g.colours.palette), 168., ids.iter().map(|id| prints::called(id).into()).collect(), false, move |s, i| {
            crate::air::paint(s, ids[i])
        }))
        .child(k.push("air", "", "Al aire", Look::Primary, false, crate::air::live));
    let lists = !d.plans.is_empty() || !d.log.is_empty();
    let h = if lists { 48. + 88. } else { 48. };
    let mut r = k.rack([0., 0., w, h], "").child(line.absolute(14., 0.));
    if lists {
        let half = (w - 28. - 20.) / 2.;
        let entry = |bar: i64, said: String, faint: bool| {
            row()
                .size(half, 19.)
                .gap(10.)
                .items_center()
                .child(text(format!("{:03}", bar + 1)).font(TextStyle::new(11.5, 500.).family(FIGURES)).color(k.band(0)))
                .child(words(said, 12.5, 440., if faint { k.muted } else { k.ink }).truncate().shrink())
        };
        let mut next = area([14., 50., half, 80.]).role("list").label("Lo que viene");
        if d.plans.is_empty() {
            next = next.child(words("Sin cambios en espera", 12.5, 440., k.muted).absolute(0., 1.))
        }
        for (i, (bar, ops)) in d.plans.iter().enumerate() {
            let when = if s.g.running { format!(" · en {} comp.", bar - d.bar) } else { String::new() };
            next = next.child(entry(*bar, format!("{ops}{when}"), false).absolute(0., 20. * i as f32))
        }
        let mut past = area([34. + half, 50., half, 80.]).role("list").label("Lo que pasó");
        for (i, e) in d.log.iter().rev().take(4).enumerate() {
            let said = format!("{} · {}{}", e.dj, if e.failed { "no se hizo · " } else { "" }, e.say);
            past = past.child(entry(e.bar, said, e.failed).absolute(0., 20. * i as f32))
        }
        r = r.child(next).child(past)
    }
    (r, h)
}
