#!/usr/bin/env python3
"""Pull the school's timetable from its Shahaf site into data/timetable.json.

Usage: python3 scripts/sync_shahaf.py data/timetable.json
Prints CHANGED, UNCHANGED or FAILED.

Source: https://shakeds.shahaf.site (public, the same pages students see in Shahaf).
Every 15 minutes on school days GitHub Actions runs this, so the site follows Shahaf by itself:
the regular timetable, this week and next week with substitutions and cancellations,
and the upcoming exams. Nothing personal is stored; a student's choice of class and
groups stays in their own phone.
"""
import sys, re, json, time, html, datetime as dt, urllib.request

BASE = "https://shakeds.shahaf.site/"
UA = {"User-Agent": "Mozilla/5.0 (school-site timetable sync)"}


def get(params, tries=3):
    url = BASE + "?" + params
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return r.read().decode("utf-8")
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(3 * (i + 1))


def clean(s):
    s = re.sub(r"<br\s*/?>", "\n", s)
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s).replace("\xa0", " ")
    return "\n".join(re.sub(r"\s+", " ", x).strip() for x in s.split("\n")).strip()


def classes(page):
    out = []
    sel = re.search(r"<select[^>]*>(.*?)</select>", page, re.S)
    for v, name in re.findall(r'<option[^>]*value="(\d+)"[^>]*>([^<]*)', sel.group(1) if sel else page):
        name = re.sub(r"\s+", " ", html.unescape(name)).strip()
        m = re.match(r"([א-ת]+)-(\d+)\s*(.*)", name)
        if m:
            out.append({"id": int(v), "grade": m.group(1), "num": int(m.group(2)), "name": f"{m.group(1)}-{m.group(2)}",
                        "teacher": m.group(3).strip()})
    return out


def lesson(div):
    """<b>subject</b>&nbsp;&nbsp;(room)<br/>teacher"""
    m = re.match(r"\s*<b>(.*?)</b>(.*?)<br\s*/?>(.*)", div, re.S)
    if not m:
        return {"s": clean(div)}
    room = clean(m.group(2)).strip()
    room = room[1:-1].strip() if room.startswith("(") and room.endswith(")") else room
    o = {"s": clean(m.group(1))}
    if room: o["r"] = room
    t = clean(m.group(3))
    if t: o["t"] = t
    return o


def change(kind, div):
    txt = clean(div)
    if kind == "Fill":            # "absent teacher <- substitute room"
        a, _, b = txt.partition("<-")
        return {"k": "fill", "t": a.strip(), "x": b.strip()}
    head, _, tail = txt.partition("\n")
    if kind == "Free":            # "subject, teacher\nwhat to do"
        s, _, t = head.rpartition(", ")
        return {"k": "free", "s": s.strip() or head, "t": t.strip(), "x": tail.strip()}
    o = {"k": "exam" if kind == "Exam" else "event", "x": head}
    g = re.match(r"לקבוצה של (.*)", tail.strip())
    if g: o["t"] = g.group(1).strip()
    elif tail.strip(): o["x"] += " · " + tail.strip()
    return o


def table(page):
    """-> days [{d:'2026-12-20', h:holiday}], hours {n:[from,to]}, cells [[day,hour,[items]]]"""
    t = re.search(r'<table class="TTTable".*?</table>', page, re.S)
    if not t:
        return None
    t = t.group(0)
    rows = re.findall(r"<tr>(.*?)</tr>", t, re.S)
    days = []
    for d, c in re.findall(r'<td class="CTitle" data-day="(\d)">(.*?)</td>', rows[0], re.S):
        dm = re.search(r"(\d{1,2})\.(\d{1,2})", c)
        hol = re.search(r'class="Holiday">(.*?)</span>', c, re.S)
        days.append({"day": int(d), "dm": [int(dm.group(1)), int(dm.group(2))] if dm else None,
                     "h": clean(hol.group(1)) if hol else ""})
    hours, cells = {}, []
    for r in rows[1:]:
        h = re.search(r'class="CName"><b>(\d+)<br/>(.*?)</b>', r, re.S)
        if not h:
            continue
        n = int(h.group(1))
        tm = re.findall(r"(\d{1,2}:\d{2})", h.group(2))
        if len(tm) >= 2: hours[n] = tm[:2]
        for d, c in re.findall(r'<td class="TTCell" data-day="(\d)">(.*?)</td>', r, re.S):
            items = []
            for cls, div in re.findall(r'<div class="(TTLesson|TTChange Table\w+Change)">(.*?)</div>', c, re.S):
                if cls == "TTLesson": items.append(lesson(div))
                else: items.append(change(re.search(r"Table(\w+)Change", cls).group(1), div))
            if items:
                cells.append([int(d), n, items])
    return {"days": days, "hours": hours, "cells": cells}


def exams(page):
    out = []
    for li in re.findall(r'<li class="ChangesInfo">(.*?)</li>', page, re.S):
        m = re.match(r"\s*(\d{1,2})\.(\d{1,2})\.(\d{4}),\s*<b>(.*?)</b>(.*)", li, re.S)
        if not m:
            continue
        rest = clean(m.group(5))
        o = {"d": f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}", "x": clean(m.group(4))}
        hh = re.search(r"משיעור (\d+) עד שיעור (\d+)", rest)
        if hh: o["h"] = [int(hh.group(1)), int(hh.group(2))]
        elif re.search(r"שיעור (\d+)", rest): o["h"] = [int(re.search(r"שיעור (\d+)", rest).group(1))] * 2
        g = re.search(r"בקבוצה של (.*?)(?:, חדר:|$)", rest)
        if g: o["t"] = g.group(1).strip()
        rm = re.search(r"חדר: (.*)$", rest)
        if rm: o["r"] = rm.group(1).strip()
        cl = re.search(r"לכיתות: (.*?)(?: בקבוצה של|, חדר:|$)", rest)
        if cl: o["c"] = [re.match(r"[א-ת]+-\d+", x.strip()).group(0) for x in cl.group(1).split(",") if re.match(r"[א-ת]+-\d+", x.strip())]
        out.append(o)
    return out


def with_dates(tb, today):
    """Shahaf shows dd.mm only; find the year from today's date."""
    for d in tb["days"]:
        if not d["dm"]:
            d["d"] = None
        else:
            day, mon = d["dm"]
            y = today.year + (1 if mon < today.month - 6 else -1 if mon > today.month + 6 else 0)
            d["d"] = f"{y}-{mon:02d}-{day:02d}"
        del d["dm"]
    return tb


def main(path):
    today = dt.date.today()
    first = get("cls=1&tab=timetable")
    cls = classes(first)
    if len(cls) < 10:
        raise RuntimeError("class list not found")
    upd = re.search(r"מעודכן ל:\s*([\d.]+),\s*שעה:\s*([\d:]+)", first)
    stamp = f"{upd.group(1)} {upd.group(2)}" if upd else ""
    try:
        old = json.load(open(path, encoding="utf-8"))
    except FileNotFoundError:
        old = {}
    # Shahaf was not exported again since the last sync today: one page was enough to know
    if stamp and old.get("shahafUpdated") == stamp and old.get("syncedAt", "")[:10] == today.isoformat():
        print("UNCHANGED"); return
    out = {"source": BASE, "shahafUpdated": stamp,
           "classes": cls, "hours": {}, "regular": {}, "weeks": {}, "exams": {}}
    for c in cls:
        i = c["id"]
        reg = table(first if i == 1 else get(f"cls={i}&tab=timetable"))
        w0 = table(get(f"cls={i}&tab=changestable"))
        w1 = table(get(f"cls={i}&tab=changestable&week=1"))
        ex = exams(get(f"cls={i}&tab=exams"))
        if not reg:
            raise RuntimeError(f"no timetable for {c['name']}")
        for tb in (reg, w0, w1):
            if tb: out["hours"].update({str(k): v for k, v in tb["hours"].items()})
        out["regular"][str(i)] = reg["cells"]
        out["weeks"][str(i)] = [{"days": with_dates(w, today)["days"], "cells": w["cells"]} for w in (w0, w1) if w]
        out["exams"][str(i)] = ex
        time.sleep(0.3)
    out["hours"] = dict(sorted(out["hours"].items(), key=lambda kv: int(kv[0])))
    out["syncedAt"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("CHANGED")


if __name__ == "__main__":
    try:
        main(sys.argv[1] if len(sys.argv) > 1 else "data/timetable.json")
    except Exception as e:
        print("FAILED", e)
        sys.exit(1)
