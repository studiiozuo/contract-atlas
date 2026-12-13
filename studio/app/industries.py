"""Industry playbooks: how to find each kind of business, how well animation fits it,
and concept starting points. The concept templates are generic creative angles for an
industry (not claims about any specific business); the Creative Opportunity agent
personalises them with verified facts, or uses them as-is when Claude is not configured.
"""
from __future__ import annotations

INDUSTRIES: dict[str, dict] = {
    "restaurant": {
        "label": "Restaurants & food trucks",
        "queries": ["restaurant", "food truck", "cafe", "taco truck", "pizzeria"],
        "suitability": 20,
        "default_package": "growth",
        "concepts": [
            ("Signature Dish Hero", "An animated mascot presents the signature meal as a slow-motion hero shot, ending on today's offer."),
            ("From Kitchen to You", "A playful animated journey of fresh ingredients becoming the dish, finishing with location and hours."),
            ("Daily Special Loop", "A short vertical loop announcing the weekly special, made for Reels and Stories."),
        ],
    },
    "car_dealership": {
        "label": "Car dealerships",
        "queries": ["car dealership", "used car dealer", "auto sales"],
        "suitability": 18,
        "default_package": "premium",
        "concepts": [
            ("Cinematic Showroom", "A stylised cinematic reveal of featured vehicles with financing call-out."),
            ("Trade-In Made Simple", "An animated three-step explainer of the trade-in process."),
            ("Weekend Sales Event", "A high-energy 15-second countdown spot for a sales event."),
        ],
    },
    "auto_repair": {
        "label": "Auto repair shops",
        "queries": ["auto repair shop", "mechanic", "brake repair", "oil change"],
        "suitability": 18,
        "default_package": "growth",
        "concepts": [
            ("What's That Noise?", "An animated car character explains warning signs and why to book an inspection."),
            ("Inside the Service Bay", "A clean explainer of the diagnostic process that builds trust."),
            ("Seasonal Check-Up", "A short seasonal reminder spot with a booking call to action."),
        ],
    },
    "roofing": {
        "label": "Roofing companies",
        "queries": ["roofing contractor", "roof repair", "roof replacement"],
        "suitability": 20,
        "default_package": "growth",
        "concepts": [
            ("Roof Replacement Explained", "A cutaway animation showing each layer of a roof replacement, step by step."),
            ("Storm Damage Checklist", "An animated checklist of storm-damage signs that ends with a free inspection offer."),
            ("Before & After Story", "An animated homeowner story from a leaking roof to peace of mind."),
        ],
    },
    "hvac": {
        "label": "HVAC companies",
        "queries": ["HVAC contractor", "air conditioning repair", "furnace repair"],
        "suitability": 20,
        "default_package": "growth",
        "concepts": [
            ("How Your System Breathes", "A cutaway explainer of how a heating and cooling system works and why maintenance matters."),
            ("Heatwave Hero", "A mascot technician rescues a family from a heatwave."),
            ("Maintenance Plan in 30s", "A clear explainer of the maintenance plan's benefits."),
        ],
    },
    "plumbing": {
        "label": "Plumbing companies",
        "queries": ["plumber", "plumbing company", "drain cleaning", "water heater repair"],
        "suitability": 20,
        "default_package": "growth",
        "concepts": [
            ("Hidden Leak Detective", "An animated detective tracks down a hidden leak, showing what professional detection looks like."),
            ("Water Heater Explainer", "Repair or replace? A simple animated decision guide."),
            ("24/7 Emergency Spot", "A punchy 15-second spot for emergency service."),
        ],
    },
    "dental": {
        "label": "Dental offices",
        "queries": ["dentist", "dental office", "family dentistry", "orthodontist"],
        "suitability": 18,
        "default_package": "growth",
        "concepts": [
            ("Your First Visit", "A friendly animation that walks anxious patients through a first visit."),
            ("Procedure Explainer", "A clear, calm animated explainer of a featured treatment."),
            ("Smile Mascot for Kids", "A kid-friendly tooth character for family dentistry."),
        ],
    },
    "real_estate": {
        "label": "Real estate agencies",
        "queries": ["real estate agency", "realtor", "real estate brokerage"],
        "suitability": 16,
        "default_package": "growth",
        "concepts": [
            ("Neighbourhood Story", "An illustrated animated tour of what makes the area special."),
            ("Selling in 5 Steps", "An animated explainer of the agency's selling process."),
            ("Agent Brand Intro", "A stylised introduction to the team and their promise."),
        ],
    },
    "gym": {
        "label": "Gyms & fitness studios",
        "queries": ["gym", "fitness studio", "yoga studio", "CrossFit", "pilates studio"],
        "suitability": 18,
        "default_package": "growth",
        "concepts": [
            ("Transformation Journey", "An animated member journey from first class to goal reached."),
            ("Class Lineup", "A dynamic animated schedule of featured classes."),
            ("New Member Offer", "A vertical 15-second promo for the intro offer."),
        ],
    },
    "barber": {
        "label": "Barber shops",
        "queries": ["barber shop", "barbershop", "men's grooming"],
        "suitability": 15,
        "default_package": "starter",
        "concepts": [
            ("Fresh Cut Reveal", "A stylised animated fade-to-fresh reveal with booking link."),
            ("Shop Vibe", "An illustrated loop capturing the shop's personality."),
            ("Loyalty Offer", "A short promo for a loyalty or referral offer."),
        ],
    },
    "clothing": {
        "label": "Clothing brands",
        "queries": ["clothing boutique", "streetwear brand", "apparel store"],
        "suitability": 17,
        "default_package": "growth",
        "concepts": [
            ("Collection Drop", "An animated launch teaser for the next drop."),
            ("Brand Origin Story", "A stylised animated story of how the brand began."),
            ("Lookbook in Motion", "Animated outfit transitions for social feeds."),
        ],
    },
    "ecommerce": {
        "label": "E-commerce stores",
        "queries": ["online store", "e-commerce brand", "shop online"],
        "suitability": 19,
        "default_package": "growth",
        "concepts": [
            ("Product Launch", "An animated product launch showing the problem it solves."),
            ("How It Works", "A three-step animated explainer for the hero product."),
            ("Unboxing Animation", "A satisfying animated unboxing for ads."),
        ],
    },
    "entertainment": {
        "label": "Local entertainment venues",
        "queries": ["entertainment venue", "bowling alley", "escape room", "live music venue", "arcade"],
        "suitability": 18,
        "default_package": "growth",
        "concepts": [
            ("Event Night Promo", "A high-energy animated promo for an upcoming event."),
            ("Party Packages", "An animated explainer of group and party bookings."),
            ("Venue Mascot", "A memorable mascot that guides guests through the venue."),
        ],
    },
}


def industry(key: str) -> dict:
    return INDUSTRIES.get(key) or {
        "label": key.replace("_", " ").title(), "queries": [key], "suitability": 10,
        "default_package": "starter", "concepts": [],
    }
