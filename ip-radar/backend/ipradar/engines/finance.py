"""Financial model. Booked revenue (signed client work) is kept strictly separate from speculative
revenue (ads, sponsorships, merchandise, licensing), which only ever appears inside scenarios."""
from __future__ import annotations

DEFAULT_ASSUMPTIONS = {
    "cost_per_episode": 100.0,             # direct AI generation / tools cost per 90s episode
    "labor_hours_per_episode": 1.0,
    "client_revenue_per_episode": 500.0,
    "episodes_per_season": 18,             # target 15–20
    "founder_salary_target": 150000.0,
    "working_hours_per_year": 2000,
    "software_per_month": 150.0,
    "marketing_per_month": 200.0,
    "contractor_per_episode": 0.0,
    "booked_client_episodes": 0,           # signed, invoiceable work only
    "planned_client_episodes_per_month": 20,
    "own_seasons_per_year": 4,
    # Speculative inputs — placeholders to be replaced with real data; never treated as booked.
    "views_per_episode": 5000,
    "ad_rpm": 1.0,                         # creator revenue per 1,000 views (short-form RPMs are low; verify)
    "sponsorship_per_season": 0.0,
    "merch_units_per_year": 0,
    "merch_margin_per_unit": 8.0,
    "licensing_per_year": 0.0,
    "monthly_budget_limit": 1000.0,        # hard cap the agents' paid tasks must respect
    "max_episodes_per_month": 40,          # production throughput limit
}

SCENARIOS = {"conservative": {"client": 0.5, "spec": 0.25}, "base": {"client": 1.0, "spec": 1.0},
             "aggressive": {"client": 1.5, "spec": 3.0}}


def model(a: dict | None = None) -> dict:
    a = {**DEFAULT_ASSUMPTIONS, **(a or {})}
    rate = a["founder_salary_target"] / max(1, a["working_hours_per_year"])
    unit_cost = a["cost_per_episode"] + a["contractor_per_episode"]
    fixed_year = 12 * (a["software_per_month"] + a["marketing_per_month"])
    margin_client = a["client_revenue_per_episode"] - unit_cost
    hours_cap_eps = a["working_hours_per_year"] / max(0.01, a["labor_hours_per_episode"]) / 12

    booked = {"episodes": a["booked_client_episodes"],
              "revenue": round(a["booked_client_episodes"] * a["client_revenue_per_episode"], 2),
              "direct_cost": round(a["booked_client_episodes"] * unit_cost, 2)}

    scenarios = {}
    for name, m in SCENARIOS.items():
        client_eps_month = min(a["planned_client_episodes_per_month"] * m["client"], a["max_episodes_per_month"], hours_cap_eps)
        own_eps = a["own_seasons_per_year"] * a["episodes_per_season"]
        own_eps_month = own_eps / 12
        # throughput: own episodes compete for the same hours / episode cap
        spare = max(0.0, min(a["max_episodes_per_month"], hours_cap_eps) - client_eps_month)
        own_eps_month = min(own_eps_month, spare)
        own_eps_year = own_eps_month * 12
        client_eps_year = client_eps_month * 12
        rev = {
            "client_contracts": client_eps_year * a["client_revenue_per_episode"],
            "advertising": own_eps_year * a["views_per_episode"] * m["spec"] * a["ad_rpm"] / 1000,
            "sponsorship": (own_eps_year / max(1, a["episodes_per_season"])) * a["sponsorship_per_season"] * m["spec"],
            "merchandise_contribution": a["merch_units_per_year"] * m["spec"] * a["merch_margin_per_unit"],
            "licensing": a["licensing_per_year"] * m["spec"],
        }
        eps_total = client_eps_year + own_eps_year
        cost = {
            "direct_production": eps_total * a["cost_per_episode"],
            "contractors": eps_total * a["contractor_per_episode"],
            "software": 12 * a["software_per_month"],
            "marketing": 12 * a["marketing_per_month"],
        }
        hours = eps_total * a["labor_hours_per_episode"]
        total_rev, total_cost = sum(rev.values()), sum(cost.values())
        profit = total_rev - total_cost
        scenarios[name] = {
            "episodes": {"client": round(client_eps_year), "own": round(own_eps_year)},
            "labor_hours": round(hours, 1),
            "revenue": {k: round(v, 2) for k, v in rev.items()},
            "speculative_revenue": round(total_rev - rev["client_contracts"], 2),
            "costs": {k: round(v, 2) for k, v in cost.items()},
            "total_revenue": round(total_rev, 2), "total_cost": round(total_cost, 2),
            "profit_before_salary": round(profit, 2),
            "salary_coverage_pct": round(100 * profit / a["founder_salary_target"], 1) if a["founder_salary_target"] else None,
            "effective_hourly": round(profit / hours, 2) if hours else None,
        }

    # Break-even: client episodes/month to cover fixed costs + founder salary.
    need_year = fixed_year + a["founder_salary_target"]
    be_eps_month = need_year / 12 / margin_client if margin_client > 0 else None
    views_be = None
    per_view = a["ad_rpm"] / 1000
    if per_view > 0:
        views_be = round(unit_cost / per_view)   # views per own episode to recover its direct cost from ads alone
    return {
        "assumptions": a,
        "implied_hourly_rate": round(rate, 2),
        "unit_economics": {"client_margin_per_episode": round(margin_client, 2), "unit_cost": unit_cost,
                           "client_margin_per_labor_hour": round(margin_client / max(0.01, a["labor_hours_per_episode"]), 2)},
        "booked": booked,
        "break_even": {
            "client_episodes_per_month_for_salary": round(be_eps_month, 1) if be_eps_month else None,
            "client_episodes_per_month_for_fixed_costs": round(fixed_year / 12 / margin_client, 1) if margin_client > 0 else None,
            "views_per_own_episode_to_cover_direct_cost": views_be,
            "throughput_cap_episodes_per_month": round(min(a["max_episodes_per_month"], hours_cap_eps), 1),
            "feasible_within_throughput": bool(be_eps_month and be_eps_month <= min(a["max_episodes_per_month"], hours_cap_eps)),
        },
        "season": {"episodes": a["episodes_per_season"], "direct_cost": round(a["episodes_per_season"] * unit_cost, 2),
                   "labor_hours": a["episodes_per_season"] * a["labor_hours_per_episode"],
                   "client_equivalent_value": a["episodes_per_season"] * a["client_revenue_per_episode"]},
        "scenarios": scenarios,
        "notes": ["Only 'booked' revenue is real. Every scenario line except client contracts is speculative.",
                  "Ad RPM, views, sponsorship and merchandise inputs are placeholders: replace them with your own data.",
                  "Client contract volume in scenarios is planned, not signed."],
    }
