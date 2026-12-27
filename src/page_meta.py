"""ページの題名と、リンクを共有したときのカード画像 (OGP) を決める"""

# 種目の表示名。カード画像は public/images/og_card/<種目ID>.jpg
EVENT_NAMES = {
    "333": "3x3x3",
    "222": "2x2x2",
    "444": "4x4x4",
    "555": "5x5x5",
    "666": "6x6x6",
    "777": "7x7x7",
    "333bf": "3x3x3 Blindfolded",
    "333fm": "3x3x3 Fewest Moves",
    "333oh": "3x3x3 One-Handed",
    "clock": "Clock",
    "fto": "FTO",
    "minx": "Megaminx",
    "pyram": "Pyraminx",
    "skewb": "Skewb",
    "sq1": "Square-1",
}

# 種目以外のカード画像
PAGE_CARDS = ("top", "weekly-results", "season-ranking", "puzzle-ranking")
DEFAULT_CARD = "top"


def event_name(eid):
    """333oh -> 3x3x3 One-Handed (知らない種目はそのまま返す)"""
    return EVENT_NAMES.get(eid, eid)


def season_label(sid):
    """20262 -> 2026 2H (形が違うものはそのまま返す)"""
    if len(sid) == 5 and sid.isdigit():
        return f"{sid[:4]} {sid[4]}H"
    return sid


def week_label(cid):
    """2026224 -> Week 24 (2026 2H) (形が違うものはそのまま返す)"""
    if len(cid) == 7 and cid.isdigit():
        return f"Week {int(cid[5:])} ({season_label(cid[:5])})"
    return cid


def og_card(name):
    """種目 ID かページのカード名から、カード画像のパスを返す (知らない名前はトップのカード)"""
    if name not in EVENT_NAMES and name not in PAGE_CARDS:
        name = DEFAULT_CARD
    return f"images/og_card/{name}.jpg"


FILTERS = {
    "event_name": event_name,
    "season_label": season_label,
    "week_label": week_label,
    "og_card": og_card,
}
