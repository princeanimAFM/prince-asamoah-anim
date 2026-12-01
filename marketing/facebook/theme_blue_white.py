"""Church Blue & White theme: turns the demo app's gold-on-cream styling into blue on white."""
REPL = [
    ("#c9a227", "#1d5fd6"),            # gold accent -> blue
    ("#b8860b", "#1747a8"),
    ("#e8cf7a", "#a9c7ff"),            # light gold -> light blue
    ("rgba(232,207,122,", "rgba(169,199,255,"),
    ("#2b2205", "#ffffff"),            # text on gold buttons -> white
    ("#f6f3ec", "#f3f6fb"),            # cream background -> soft white-blue
    ("#e7e2d6", "#e3e9f3"),            # cream borders
    ("#fffbeb", "#f3f7ff"),
    ("#2a63c0", "#2e6be6"),            # header gradient: brighter royal blue
    ("#0d2b5e", "#0b2a6b"),
    ("#5b6476", "#5a6478"),
]
EXTRA = """
  .demo, .demo2 { background:#ffffff !important; color:#1d5fd6 !important; }
  .tabbar span.on { color:#1d5fd6 !important; }
  .tile2 { box-shadow:0 6px 16px rgba(11,42,107,.10) !important; }
  .view, .screen { background:#f3f6fb; }
"""
def blue(text):
    for a, b in REPL: text = text.replace(a, b)
    return text.replace("</style>", EXTRA + "</style>", 1)
