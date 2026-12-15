"""The case catalogue: ~110 themed cases in 12 groups (the group is the `category` field, the site shows one
section per group). Plain data only - no database or framework imports - so it can be checked offline.

Fields: slug, title, category (= group), price (USD-coins), color / color2 (card gradient), theme (crate emblem),
badge, rtp (target return) and the pick filters documented in `app.services.case_planner` (rarities, weapons, names,
words, cats, item_types, lo / hi price window, n items, strict = "only this theme, never relax the filter").

The 13 cases listed in CUSTOM_ART (frontend CaseArt.tsx) have hand-made artwork: keep their slug and title.
"""
from __future__ import annotations

from app.services.case_planner import ALL, RED

# Cheap cases priced in zloty: price is stored in base coins, the UI converts coins -> PLN at the PLN rate (4.05 by default)
PLN_RATE = 4.05


def pln(zl: float) -> float:
    return round(zl / PLN_RATE, 4)


PISTOLS = ["Desert Eagle", "Glock-18", "USP-S", "P250", "Five-SeveN", "CZ75-Auto", "Tec-9", "P2000", "R8 Revolver", "Dual Berettas"]

# whole-word colour / theme vocabularies, matched against the skin part of the name ("Fractured" does not match "red")
W_RED = ["Red", "Redline", "Crimson", "Blood", "Bloodsport", "Ruby", "Scarlet", "Cardinal", "Cherry", "Maroon", "Cinnabar", "Hot Rod", "Rose", "Carmine"]
W_BLUE = ["Blue", "Azure", "Cobalt", "Sapphire", "Navy", "Cyan", "Ultramarine", "Aqua", "Cerulean", "Lapis", "Indigo", "Sky", "Bright Water", "Ocean"]
W_GREEN = ["Green", "Emerald", "Jade", "Forest", "Jungle", "Hydroponic", "Mint", "Moss", "Verdant", "Viridian"]
W_PURPLE = ["Purple", "Violet", "Amethyst", "Ultraviolet", "Lavender", "Plum", "Orchid", "Doppler", "Gamma Doppler"]
W_PINK = ["Pink", "Rose", "Sakura", "Candy", "Blossom", "Flamingo", "Cotton", "Lily", "Orchid", "Bubblegum", "Magenta", "Fuchsia", "Peach", "Blush", "Kiss"]
W_BLACK = ["Black", "Obsidian", "Night", "Midnight", "Nightshade", "Dark", "Shadow", "Onyx", "Blackout", "Carbon", "Noir", "Void"]
W_WHITE = ["White", "Ivory", "Snow", "Ice", "Frost", "Arctic", "Glacier", "Polar", "Pearl", "Bone", "Silver", "Frozen", "Cold", "Winter"]
W_ORANGE = ["Orange", "Tangerine", "Ember", "Sunset", "Lava", "Magma", "Blaze", "Inferno", "Heat", "Molten", "Solar", "Sun", "Amber"]
W_ANIMALS = ["Wolf", "Tiger", "Lion", "Panther", "Leopard", "Snake", "Serpent", "Scorpion", "Spider", "Hawk", "Howl", "Beast", "Bear", "Fox", "Cobra", "Viper", "Hound", "Predator"]
W_SKULLS = ["Skull", "Skulls", "Bone", "Reaper", "Death", "Grim", "Doom", "Skeleton", "Zombie", "Demon", "Dead", "Cadaver", "Cemetery"]

# group order = order of the sections on the site (the frontend has the names / icons / translations of every group)
GROUPS = ["Starter", "Pistols", "Rifles", "Snipers", "SMGs & Heavy", "Knives", "Gloves", "Colors", "Charms & Agents", "Themes", "Covert", "High Rollers"]

CASES: list[dict] = [
    # ---------------------------------------------------------------- Starter: Cheap everyday cases - mixed skins, big jackpots.
    dict(slug="mini-drop-099", title="Mini Drop", category="Starter", price=pln(0.99), color="#34d399", color2="#0f766e", theme="star", badge=None, rtp=0.95, rarities=ALL, lo=0.15, hi=25),
    dict(slug="boost-box-130", title="Boost Box", category="Starter", price=pln(1.30), color="#60a5fa", color2="#2563eb", theme="bolt", badge=None, rtp=0.95, rarities=ALL, lo=0.15, hi=25),
    dict(slug="double-up-200", title="Double Up", category="Starter", price=pln(2.00), color="#f59e0b", color2="#b45309", theme="flame", badge=None, rtp=0.95, rarities=ALL, lo=0.15, hi=25),
    dict(slug="aurora-box", title="Aurora Box", category="Starter", price=0.99, color="#5eead4", color2="#6366f1", theme="star", badge="NEW", rtp=0.95, rarities=ALL, lo=0.2, hi=18),
    dict(slug="rookie-box", title="Rookie Box", category="Starter", price=0.99, color="#5e98d9", color2="#2a5fa8", theme="star", badge=None, rtp=0.95, rarities=ALL),
    dict(slug="golden-koi", title="Golden Koi", category="Starter", price=1.20, color="#fb923c", color2="#e11d48", theme="wave", badge="NEW", rtp=0.95, rarities=ALL, lo=0.18, hi=20),
    dict(slug="daily-spark", title="Daily Spark", category="Starter", price=1.49, color="#4b8bff", color2="#7c5cff", theme="bolt", badge="NEW", rtp=0.95, rarities=ALL),
    dict(slug="pixel-party", title="Pixel Party", category="Starter", price=1.79, color="#a3e635", color2="#0ea5e9", theme="hex", badge=None, rtp=0.95, rarities=ALL),
    dict(slug="pocket-heat", title="Pocket Heat", category="Starter", price=1.99, color="#ff8a3d", color2="#ff3b2e", theme="flame", badge="HOT", rtp=0.95, rarities=ALL),
    dict(slug="lucky-clover", title="Lucky Clover", category="Starter", price=2.49, color="#3ddc84", color2="#0f8f5a", theme="clover", badge=None, rtp=0.95, rarities=ALL),
    dict(slug="galaxy-gem", title="Galaxy Gem", category="Starter", price=2.99, color="#c084fc", color2="#4f46e5", theme="diamond", badge="NEW", rtp=0.95, rarities=ALL, lo=0.2, hi=15),
    dict(slug="frost-bite", title="Frost Bite", category="Starter", price=2.99, color="#5ad1ff", color2="#3a6cff", theme="snow", badge=None, rtp=0.95, rarities=ALL),
    dict(slug="candy-pop", title="Candy Pop", category="Starter", price=3.99, color="#ff6ec7", color2="#9b5cff", theme="heart", badge=None, rtp=0.95, rarities=ALL),

    # ---------------------------------------------------------------- Pistols: Glock-only, USP-only, Deagle-only and other sidearm cases.
    dict(slug="glock-rush", title="Glock Rush", category="Pistols", price=2.99, color="#ffb020", color2="#b45309", theme="crosshair", badge="NEW", rtp=0.95, rarities=ALL, weapons=["Glock-18"], strict=True, lo=0.2, hi=20),
    dict(slug="silent-step", title="Silent Step", category="Pistols", price=3.99, color="#60a5fa", color2="#1e3a8a", theme="ghost", badge="NEW", rtp=0.95, rarities=ALL, weapons=["USP-S"], strict=True, lo=0.2, hi=20),
    dict(slug="revolver-roulette", title="Revolver Roulette", category="Pistols", price=4.99, color="#ef4444", color2="#7f1d1d", theme="crosshair", badge=None, rtp=0.95, rarities=ALL, weapons=["R8 Revolver"], strict=True, lo=0.2, hi=20),
    dict(slug="seven-heaven", title="Seven Heaven", category="Pistols", price=5.49, color="#34d399", color2="#065f46", theme="star", badge=None, rtp=0.95, rarities=ALL, weapons=["Five-SeveN"], strict=True, lo=0.2, hi=20),
    dict(slug="pistol-whip", title="Pistol Whip", category="Pistols", price=5.99, color="#ffb347", color2="#ff5e3a", theme="crosshair", badge=None, rtp=0.96, rarities=["Covert", "Classified"], weapons=PISTOLS, strict=True),
    dict(slug="eagle-eye", title="Eagle Eye", category="Pistols", price=7.99, color="#fbbf24", color2="#92400e", theme="crosshair", badge=None, rtp=0.96, rarities=['Restricted', 'Classified', 'Covert'], weapons=["Desert Eagle"], strict=True),
    dict(slug="glock-frenzy", title="Glock Frenzy", category="Pistols", price=8.99, color="#fb7185", color2="#be123c", theme="crosshair", badge=None, rtp=0.96, rarities=['Restricted', 'Classified', 'Covert'], weapons=["Glock-18"], strict=True),
    dict(slug="whisper-kill", title="Whisper Kill", category="Pistols", price=11.99, color="#a78bfa", color2="#4338ca", theme="ghost", badge=None, rtp=0.96, rarities=['Restricted', 'Classified', 'Covert'], weapons=["USP-S"], strict=True),
    dict(slug="sidearm-fury", title="Sidearm Fury", category="Pistols", price=12.99, color="#ff7a45", color2="#d6284a", theme="crosshair", badge=None, rtp=0.96, rarities=RED, cats=["Pistols"]),
    dict(slug="glockwork", title="Glockwork", category="Pistols", price=24.99, color="#f59e0b", color2="#7c2d12", theme="hex", badge=None, rtp=0.96, rarities=RED + ["Classified"], weapons=["Glock-18"], strict=True, lo=0.3, hi=14),
    dict(slug="wild-west", title="Wild West", category="Pistols", price=32.99, color="#d97706", color2="#78350f", theme="crosshair", badge=None, rtp=0.96, rarities=RED + ["Classified"], weapons=["Desert Eagle", "R8 Revolver"], strict=True),
    dict(slug="silencer-club", title="Silencer Club", category="Pistols", price=34.99, color="#38bdf8", color2="#0f172a", theme="shield", badge=None, rtp=0.96, rarities=RED + ["Classified"], weapons=["USP-S"], strict=True, lo=0.3, hi=14),
    dict(slug="hand-cannon", title="Hand Cannon", category="Pistols", price=44.99, color="#f97316", color2="#7c2d12", theme="flame", badge=None, rtp=0.96, rarities=RED + ["Classified"], weapons=["Desert Eagle"], strict=True, lo=0.3, hi=14),
    dict(slug="glock-god", title="Glock God", category="Pistols", price=59.99, color="#fde047", color2="#b45309", theme="crown", badge=None, rtp=0.96, rarities=['Restricted', 'Classified', 'Covert'], weapons=["Glock-18"], strict=True, lo=0.2, hi=21),

    # ---------------------------------------------------------------- Rifles: AK-47, M4 and assault rifle cases.
    dict(slug="assault-rush", title="Assault Rush", category="Rifles", price=5.49, color="#fb923c", color2="#9a3412", theme="bolt", badge=None, rtp=0.95, rarities=ALL, weapons=["FAMAS", "Galil AR", "AUG", "SG 553"], strict=True, lo=0.2, hi=20),
    dict(slug="ak-academy", title="AK Academy", category="Rifles", price=6.99, color="#f87171", color2="#991b1b", theme="bolt", badge=None, rtp=0.95, rarities=['Mil-Spec Grade', 'Restricted', 'Classified'], weapons=["AK-47"], strict=True, lo=0.2, hi=20),
    dict(slug="carbine-club", title="Carbine Club", category="Rifles", price=9.99, color="#60a5fa", color2="#1d4ed8", theme="shield", badge=None, rtp=0.96, rarities=['Restricted', 'Classified', 'Covert'], weapons=["M4A4", "M4A1-S"], strict=True),
    dict(slug="ruby-rifles", title="Ruby Rifles", category="Rifles", price=14.99, color="#e8334f", color2="#7a1230", theme="gem", badge=None, rtp=0.96, rarities=RED, cats=["Rifles"]),
    dict(slug="ak-inferno", title="AK Inferno", category="Rifles", price=29.99, color="#ff4d2e", color2="#ffb22e", theme="flame", badge="HOT", rtp=0.96, rarities=RED, weapons=["AK-47"], strict=True),
    dict(slug="m4-legion", title="M4 Legion", category="Rifles", price=34.99, color="#4f86f7", color2="#1d3fa0", theme="shield", badge=None, rtp=0.96, rarities=RED, weapons=["M4A4", "M4A1-S"], strict=True),
    dict(slug="steel-rain", title="Steel Rain", category="Rifles", price=54.99, color="#60a5fa", color2="#1e3a8a", theme="shield", badge=None, rtp=0.96, rarities=["Covert", "Classified"], cats=["Rifles"], lo=0.3, hi=14),
    dict(slug="ak-warlord", title="AK Warlord", category="Rifles", price=59.99, color="#ef4444", color2="#450a0a", theme="skull", badge="HOT", rtp=0.96, rarities=RED + ["Classified"], weapons=["AK-47"], strict=True, lo=0.3, hi=14),
    dict(slug="m4-showdown", title="M4 Showdown", category="Rifles", price=74.99, color="#3b82f6", color2="#172554", theme="diamond", badge=None, rtp=0.96, rarities=RED + ["Classified"], weapons=["M4A4", "M4A1-S"], strict=True, lo=0.3, hi=14),
    dict(slug="ak-legend", title="AK Legend", category="Rifles", price=249.99, color="#fbbf24", color2="#7f1d1d", theme="crown", badge=None, rtp=0.96, rarities=RED, weapons=["AK-47"], strict=True, lo=0.3, hi=14),

    # ---------------------------------------------------------------- Snipers: AWP and scout cases.
    dict(slug="scouts-honor", title="Scout's Honor", category="Snipers", price=3.99, color="#4ade80", color2="#166534", theme="crosshair", badge=None, rtp=0.95, rarities=ALL, weapons=["SSG 08"], strict=True, lo=0.2, hi=20),
    dict(slug="scope-creep", title="Scope Creep", category="Snipers", price=8.99, color="#2dd4bf", color2="#134e4a", theme="crosshair", badge=None, rtp=0.96, rarities=['Restricted', 'Classified', 'Covert'], weapons=["AWP"], strict=True),
    dict(slug="longshot", title="Longshot", category="Snipers", price=29.99, color="#22c55e", color2="#14532d", theme="crosshair", badge=None, rtp=0.96, rarities=RED + ["Classified"], weapons=["AWP"], strict=True, lo=0.3, hi=14),
    dict(slug="snipers-den", title="Sniper's Den", category="Snipers", price=39.99, color="#2fb67c", color2="#0e6b4b", theme="crosshair", badge=None, rtp=0.96, rarities=RED, weapons=["AWP", "SSG 08", "SCAR-20", "G3SG1"], strict=True),
    dict(slug="one-tap", title="One Tap", category="Snipers", price=119.99, color="#a3e635", color2="#365314", theme="star", badge=None, rtp=0.96, rarities=RED, weapons=["AWP"], strict=True, lo=0.3, hi=25),

    # ---------------------------------------------------------------- SMGs & Heavy: SMGs, shotguns and machine guns.
    dict(slug="belt-fed", title="Belt Fed", category="SMGs & Heavy", price=2.49, color="#94a3b8", color2="#475569", theme="hex", badge=None, rtp=0.95, rarities=ALL, weapons=["M249", "Negev"], strict=True, lo=0.1, hi=8),
    dict(slug="pump-action", title="Pump Action", category="SMGs & Heavy", price=3.49, color="#fb923c", color2="#92400e", theme="hex", badge=None, rtp=0.95, rarities=ALL, cats=["Heavy"]),
    dict(slug="spray-and-pray", title="Spray & Pray", category="SMGs & Heavy", price=4.49, color="#facc15", color2="#a16207", theme="bolt", badge=None, rtp=0.95, rarities=ALL, cats=["SMGs"], strict=True, lo=0.2, hi=20),
    dict(slug="scattergun", title="Scattergun", category="SMGs & Heavy", price=5.99, color="#f59e0b", color2="#78350f", theme="hex", badge=None, rtp=0.95, rarities=ALL, weapons=["Nova", "XM1014", "MAG-7", "Sawed-Off"], strict=True, lo=0.2, hi=20),
    dict(slug="rush-b", title="Rush B", category="SMGs & Heavy", price=14.99, color="#f97316", color2="#9a3412", theme="rocket", badge=None, rtp=0.96, rarities=['Restricted', 'Classified', 'Covert'], cats=["SMGs"], strict=True),
    dict(slug="smg-storm", title="SMG Storm", category="SMGs & Heavy", price=19.99, color="#f2a33a", color2="#c2410c", theme="bolt", badge=None, rtp=0.96, rarities=RED + ["Classified"], cats=["SMGs"]),
    dict(slug="heavy-metal", title="Heavy Metal", category="SMGs & Heavy", price=69.99, color="#94a3b8", color2="#334155", theme="hex", badge=None, rtp=0.96, rarities=["Covert", "Classified"], cats=["Heavy"]),

    # ---------------------------------------------------------------- Knives: Knife cases: single models and finishes.
    dict(slug="street-shivs", title="Street Shivs", category="Knives", price=44.99, color="#a3a3a3", color2="#3f3f46", theme="blade", badge=None, rtp=0.96, rarities=RED, weapons=["Shadow Daggers", "Navaja Knife", "Survival Knife", "Paracord Knife"], strict=True, lo=0.3, hi=10),
    dict(slug="rogue-blades", title="Rogue Blades", category="Knives", price=59.99, color="#9b5cff", color2="#4c1d95", theme="blade", badge=None, rtp=0.96, rarities=RED, cats=["Knives"]),
    dict(slug="switch-blades", title="Switch Blades", category="Knives", price=84.99, color="#38bdf8", color2="#0369a1", theme="blade", badge=None, rtp=0.96, rarities=RED, weapons=["Flip Knife", "Gut Knife"], strict=True, lo=0.3, hi=12),
    dict(slug="new-blood", title="New Blood", category="Knives", price=79.99, color="#f43f5e", color2="#4c0519", theme="blade", badge=None, rtp=0.96, rarities=RED, weapons=["Kukri Knife", "Nomad Knife", "Ursus Knife", "Classic Knife"], strict=True, lo=0.3, hi=10),
    dict(slug="knife-club", title="Knife Club", category="Knives", price=129.99, color="#e879f9", color2="#86198f", theme="blade", badge=None, rtp=0.96, rarities=RED, cats=["Knives"]),
    dict(slug="blade-dancer", title="Blade Dancer", category="Knives", price=179.99, color="#34d399", color2="#0f766e", theme="blade", badge=None, rtp=0.96, rarities=RED, weapons=["Bayonet", "M9 Bayonet", "Flip Knife", "Gut Knife", "Huntsman Knife", "Falchion Knife", "Bowie Knife", "Shadow Daggers"], strict=True),
    dict(slug="doppler-dreams", title="Doppler Dreams", category="Knives", price=189.99, color="#c084fc", color2="#6d28d9", theme="gem", badge="NEW", rtp=0.96, rarities=RED, words=["Doppler", "Gamma Doppler"], cats=["Knives"], strict=True, lo=0.25, hi=8),
    dict(slug="butterfly-effect", title="Butterfly Effect", category="Knives", price=749.99, color="#c05cff", color2="#6d28d9", theme="blade", badge=None, rtp=0.96, rarities=RED, weapons=["Butterfly Knife"], strict=True),
    dict(slug="bayonet-brigade", title="Bayonet Brigade", category="Knives", price=249.99, color="#fb7185", color2="#9f1239", theme="blade", badge=None, rtp=0.96, rarities=RED, weapons=["Bayonet", "M9 Bayonet"], strict=True, lo=0.3, hi=8),
    dict(slug="karambit-kingdom", title="Karambit Kingdom", category="Knives", price=599.99, color="#ff5e5e", color2="#b91c1c", theme="crown", badge="HOT", rtp=0.96, rarities=RED, weapons=["Karambit"], strict=True),
    dict(slug="talon-strike", title="Talon Strike", category="Knives", price=249.99, color="#f59e0b", color2="#b45309", theme="blade", badge=None, rtp=0.96, rarities=RED, weapons=["Talon Knife"], strict=True),
    dict(slug="shadow-syndicate", title="Shadow Syndicate", category="Knives", price=99.99, color="#64748b", color2="#0f172a", theme="skull", badge=None, rtp=0.96, rarities=RED, weapons=["Stiletto Knife", "Skeleton Knife", "Navaja Knife", "Survival Knife", "Paracord Knife"], strict=True),

    # ---------------------------------------------------------------- Gloves: Gloves only, by model.
    dict(slug="wrap-session", title="Wrap Session", category="Gloves", price=59.99, color="#f472b6", color2="#9d174d", theme="glove", badge=None, rtp=0.96, rarities=RED, weapons=["Hand Wraps", "Moto Gloves", "Hydra Gloves", "Bloodhound Gloves", "Broken Fang Gloves"], strict=True, lo=0.3, hi=10),
    dict(slug="drivers-seat", title="Driver's Seat", category="Gloves", price=79.99, color="#fb923c", color2="#9a3412", theme="glove", badge=None, rtp=0.96, rarities=RED, weapons=["Driver Gloves"], strict=True, lo=0.3, hi=12),
    dict(slug="glove-affair", title="Glove Affair", category="Gloves", price=99.99, color="#36c5f0", color2="#1d4ed8", theme="glove", badge=None, rtp=0.96, rarities=RED, cats=["Gloves"]),
    dict(slug="field-specialist", title="Field Specialist", category="Gloves", price=119.99, color="#4ade80", color2="#166534", theme="glove", badge=None, rtp=0.96, rarities=RED, weapons=["Specialist Gloves"], strict=True, lo=0.3, hi=10),
    dict(slug="sport-star", title="Sport Star", category="Gloves", price=189.99, color="#22d3ee", color2="#0e7490", theme="glove", badge=None, rtp=0.96, rarities=RED, weapons=["Sport Gloves"], strict=True, lo=0.3, hi=14),
    dict(slug="glove-royale", title="Glove Royale", category="Gloves", price=599.99, color="#f472b6", color2="#7e22ce", theme="glove", badge=None, rtp=0.96, rarities=RED, cats=["Gloves"]),

    # ---------------------------------------------------------------- Colors: Pick a colour: red, blue, green, pink, black ...
    dict(slug="golden-ticket", title="Golden Ticket", category="Colors", price=6.99, color="#fde047", color2="#d97706", theme="star", badge="NEW", rtp=0.96, rarities=["Covert", "Classified", "Restricted", "Mil-Spec Grade"], names=["Gold", "Midas", "Treasure", "Bullion", "Royal", "Crown", "Imperial", "Sunset", "Sun", "Amber", "Yellow", "Lemon", "Citrine"]),
    dict(slug="pink-panic", title="Pink Panic", category="Colors", price=6.99, color="#f472b6", color2="#be185d", theme="heart", badge=None, rtp=0.95, rarities=ALL, words=W_PINK, strict=True, lo=0.1, hi=40),
    dict(slug="white-out", title="White Out", category="Colors", price=7.99, color="#e2e8f0", color2="#64748b", theme="snow", badge=None, rtp=0.95, rarities=ALL, words=W_WHITE, strict=True, lo=0.2, hi=20),
    dict(slug="dark-mode", title="Dark Mode", category="Colors", price=9.99, color="#64748b", color2="#0f172a", theme="moon", badge=None, rtp=0.96, rarities=ALL, words=W_BLACK, strict=True, lo=0.2, hi=20),
    dict(slug="cobalt-club", title="Cobalt Club", category="Colors", price=12.99, color="#3b82f6", color2="#1e3a8a", theme="diamond", badge=None, rtp=0.96, rarities=ALL, words=W_BLUE, strict=True, lo=0.2, hi=20),
    dict(slug="orange-crush", title="Orange Crush", category="Colors", price=12.99, color="#fb923c", color2="#c2410c", theme="sun", badge=None, rtp=0.96, rarities=ALL, words=W_ORANGE, strict=True, lo=0.2, hi=20),
    dict(slug="seeing-red", title="Seeing Red", category="Colors", price=14.99, color="#ef4444", color2="#7f1d1d", theme="heart", badge=None, rtp=0.96, rarities=ALL, words=W_RED, strict=True, lo=0.2, hi=20),
    dict(slug="deep-sea", title="Deep Sea", category="Colors", price=17.99, color="#1fb6ff", color2="#0b4fa8", theme="wave", badge=None, rtp=0.96, rarities=["Covert", "Classified"], names=["Abyss", "Hydra", "Ocean", "Water", "Mariana", "Aqua", "Wave", "Sea"]),
    dict(slug="toxic-waste", title="Toxic Waste", category="Colors", price=22.99, color="#9dff3d", color2="#1f9d3a", theme="skull", badge=None, rtp=0.96, rarities=["Covert", "Classified", "Restricted"], names=["Toxic", "Hydroponic", "Emerald", "Poison", "Venom", "Acid", "Jungle", "Serpent", "Wasteland", "Nuclear", "Radiation", "Biohazard", "Contamination", "Fallout", "Slime", "Gamma"]),
    dict(slug="violet-vibes", title="Violet Vibes", category="Colors", price=24.99, color="#a855f7", color2="#581c87", theme="moon", badge=None, rtp=0.96, rarities=ALL, words=W_PURPLE, strict=True, lo=0.25, hi=14),
    dict(slug="emerald-city", title="Emerald City", category="Colors", price=29.99, color="#34d399", color2="#065f46", theme="gem", badge=None, rtp=0.96, rarities=ALL, words=W_GREEN, strict=True, lo=0.25, hi=14),
    dict(slug="pitch-black", title="Pitch Black", category="Colors", price=64.99, color="#475569", color2="#020617", theme="skull", badge=None, rtp=0.96, rarities=RED, words=W_BLACK, strict=True, lo=0.3, hi=12),
    dict(slug="sapphire-sky", title="Sapphire Sky", category="Colors", price=89.99, color="#60a5fa", color2="#312e81", theme="gem", badge=None, rtp=0.96, rarities=RED, words=W_BLUE, strict=True, lo=0.3, hi=12),
    dict(slug="red-baron", title="Red Baron", category="Colors", price=119.99, color="#dc2626", color2="#450a0a", theme="crown", badge=None, rtp=0.96, rarities=RED, words=W_RED, strict=True, lo=0.3, hi=12),

    # ---------------------------------------------------------------- Charms & Agents: Weapon charms (keychains) and agents.
    dict(slug="charm-pop", title="Charm Pop", category="Charms & Agents", price=0.99, color="#f9a8d4", color2="#be185d", theme="heart", badge="NEW", rtp=0.95, rarities=None, item_types=["keychain"], strict=True, lo=0.08, hi=4),
    dict(slug="key-party", title="Key Party", category="Charms & Agents", price=2.99, color="#a78bfa", color2="#5b21b6", theme="star", badge="NEW", rtp=0.95, rarities=None, item_types=["keychain"], strict=True, lo=0.1, hi=6),
    dict(slug="charm-school", title="Charm School", category="Charms & Agents", price=7.99, color="#34d399", color2="#047857", theme="star", badge=None, rtp=0.96, rarities=None, item_types=["keychain"], strict=True, lo=0.1, hi=8),
    dict(slug="counter-squad", title="Counter Squad", category="Charms & Agents", price=7.99, color="#60a5fa", color2="#1e3a8a", theme="shield", badge=None, rtp=0.96, rarities=None, item_types=["agent"], names=["FBI", "SWAT", "SEAL", "SAS", "Gendarmerie", "KSK", "TACP", "Brazilian"], strict=True, lo=0.25, hi=8),
    dict(slug="outlaw-crew", title="Outlaw Crew", category="Charms & Agents", price=19.99, color="#f87171", color2="#450a0a", theme="skull", badge=None, rtp=0.96, rarities=None, item_types=["agent"], names=["Phoenix", "Sabre", "Elite Crew", "Guerrilla Warfare", "The Professionals"], strict=True, lo=0.15, hi=3.3),
    dict(slug="charm-offensive", title="Charm Offensive", category="Charms & Agents", price=24.99, color="#fbbf24", color2="#b45309", theme="diamond", badge=None, rtp=0.96, rarities=None, item_types=["keychain"], strict=True, lo=0.1, hi=8),

    # ---------------------------------------------------------------- Themes: Story cases: dragons, ocean, neon, samurai ...
    dict(slug="hyper-drive", title="Hyper Drive", category="Themes", price=8.99, color="#f43f5e", color2="#3b82f6", theme="rocket", badge=None, rtp=0.96, rarities=["Covert", "Classified"], names=["Hyper Beast", "Neon Revolution", "Cyrex", "Vulcan", "Asiimov", "Bloodsport", "Fuel Injector", "Printstream", "Ocean Foam"]),
    dict(slug="neon-nights", title="Neon Nights", category="Themes", price=11.99, color="#ff2bd6", color2="#22d3ee", theme="bolt", badge=None, rtp=0.96, rarities=["Covert", "Classified"], names=["Neon", "Hyper Beast", "Cyrex", "Asiimov", "Fade"]),
    dict(slug="skull-squad", title="Skull Squad", category="Themes", price=12.99, color="#d4d4d8", color2="#3f3f46", theme="skull", badge=None, rtp=0.96, rarities=ALL, words=W_SKULLS, strict=True, lo=0.2, hi=20),
    dict(slug="fire-and-ice", title="Fire & Ice", category="Themes", price=15.99, color="#38bdf8", color2="#f97316", theme="flame", badge=None, rtp=0.96, rarities=["Covert", "Classified", "Restricted"], names=["Fire", "Frost", "Blaze", "Hellfire", "Inferno", "Glacier", "Frozen", "Ice", "Cold", "Burning", "Flame", "Heat"]),
    dict(slug="wild-kingdom", title="Wild Kingdom", category="Themes", price=19.99, color="#f59e0b", color2="#78350f", theme="dragon", badge=None, rtp=0.96, rarities=ALL, words=W_ANIMALS, strict=True, lo=0.25, hi=14),
    dict(slug="cyber-samurai", title="Cyber Samurai", category="Themes", price=27.99, color="#f43f5e", color2="#18181b", theme="blade", badge=None, rtp=0.96, rarities=["Covert", "Classified", "Restricted"], names=["Oni", "Kumicho", "Hannya", "Samurai", "Ronin", "Katana", "Kitsune", "Sakura", "Tatsu", "Dragon"]),
    dict(slug="ghost-protocol", title="Ghost Protocol", category="Themes", price=44.99, color="#a78bfa", color2="#3b2a8f", theme="ghost", badge=None, rtp=0.96, rarities=RED),
    dict(slug="blue-gem-club", title="Blue Gem Club", category="Themes", price=49.99, color="#3b82f6", color2="#1e3a8a", theme="diamond", badge=None, rtp=0.96, rarities=ALL, words=["Case Hardened"], strict=True, lo=0.25, hi=14),
    dict(slug="fade-factory", title="Fade Factory", category="Themes", price=59.99, color="#f472b6", color2="#f59e0b", theme="wave", badge=None, rtp=0.96, rarities=ALL, words=["Fade"], strict=True, lo=0.25, hi=14),
    dict(slug="dragons-hoard", title="Dragon's Hoard", category="Themes", price=79.99, color="#ffb22e", color2="#c2410c", theme="dragon", badge=None, rtp=0.96, rarities=RED, cats=["Rifles"], lo=0.3, hi=30),
    dict(slug="midnight-club", title="Midnight Club", category="Themes", price=119.99, color="#6366f1", color2="#1e1b4b", theme="moon", badge=None, rtp=0.96, rarities=RED),
    dict(slug="solar-flare", title="Solar Flare", category="Themes", price=249.99, color="#fbbf24", color2="#ea580c", theme="sun", badge=None, rtp=0.96, rarities=RED),
    dict(slug="arctic-empire", title="Arctic Empire", category="Themes", price=349.99, color="#7dd3fc", color2="#1e40af", theme="snow", badge=None, rtp=0.96, rarities=RED),

    # ---------------------------------------------------------------- Covert: Mixed red-tier (Covert) skins only.
    dict(slug="scarlet-sprint", title="Scarlet Sprint", category="Covert", price=4.99, color="#eb4b4b", color2="#a3122f", theme="bolt", badge=None, rtp=0.96, rarities=["Covert", "Classified"]),
    dict(slug="red-alert", title="Red Alert", category="Covert", price=7.99, color="#ff3b3b", color2="#8f0f1f", theme="shield", badge=None, rtp=0.96, rarities=RED),
    dict(slug="crimson-rush", title="Crimson Rush", category="Covert", price=9.99, color="#d6284a", color2="#ff7a45", theme="flame", badge="NEW", rtp=0.96, rarities=RED),
    dict(slug="blood-moon", title="Blood Moon", category="Covert", price=24.99, color="#b01c3a", color2="#4c0d3a", theme="moon", badge=None, rtp=0.96, rarities=RED),
    dict(slug="scarlet-fever", title="Scarlet Fever", category="Covert", price=49.99, color="#ff2e63", color2="#8f1240", theme="heart", badge=None, rtp=0.96, rarities=RED),
    dict(slug="crimson-vault", title="Crimson Vault", category="Covert", price=149.99, color="#ff2d55", color2="#9f1239", theme="diamond", badge="BEST VALUE", rtp=0.98, rarities=RED),
    dict(slug="red-empire", title="Red Empire", category="Covert", price=399.99, color="#e11d48", color2="#7f1d1d", theme="crown", badge=None, rtp=0.96, rarities=RED),

    # ---------------------------------------------------------------- High Rollers: The most expensive cases of the site.
    dict(slug="obsidian-throne", title="Obsidian Throne", category="High Rollers", price=899.99, color="#a855f7", color2="#0f0a1e", theme="crown", badge=None, rtp=0.96, rarities=RED, hi=10),
    dict(slug="black-market", title="Black Market", category="High Rollers", price=999.99, color="#7c3aed", color2="#1e1b4b", theme="diamond", badge=None, rtp=0.96, rarities=RED, hi=10),
    dict(slug="golden-age", title="Golden Age", category="High Rollers", price=1249.99, color="#facc15", color2="#a16207", theme="crown", badge=None, rtp=0.97, rarities=RED, hi=10),
    dict(slug="royal-flush", title="Royal Flush", category="High Rollers", price=1500.00, color="#eab308", color2="#7c2d12", theme="crown", badge="TOP", rtp=0.97, rarities=RED, hi=10),

]

# demo packs from the very first version + cases dropped from the ladder (price cap is now 1500)
LEGACY_SLUGS = ["knife-royale", "neon-rifles", "sticker-capsule", "starter-drop", "the-whale"]

CASE_META: dict[str, dict] = {
    c["slug"]: {"color": c["color"], "color2": c.get("color2", c["color"]), "theme": c.get("theme", "star"), "badge": c["badge"]}
    for c in CASES
}
