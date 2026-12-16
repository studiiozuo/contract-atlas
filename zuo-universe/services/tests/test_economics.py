import math

from zuo_services.economics import calculate, format_duration


def test_brief_defaults():
    r = calculate()  # 90 s, 1 h, $100, $500, 12 episodes
    assert r.runtime_seconds == 1080
    assert r.hours == 12
    assert r.expenses == 1200
    assert r.revenue == 6000
    assert r.contribution == 4800
    assert math.isclose(r.margin, 0.8)


def test_clamps_match_typescript():
    r = calculate(duration=-5, hours=float("nan"), cost="x", revenue=0, episodes=0)
    assert r.runtime_seconds == 0 and r.hours == 0 and r.expenses == 0
    assert r.margin == 0  # no revenue -> no division by zero
    assert calculate(episodes=5000).runtime_seconds == 90 * 1000


def test_format_duration():
    assert format_duration(90) == "1:30"
    assert format_duration(1080) == "18:00"
    assert format_duration(3725) == "1:02:05"
