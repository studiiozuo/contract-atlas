"""Database models. Every research artefact keeps its provenance (source + URL + timestamp)."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Author(Base):
    __tablename__ = "authors"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(300))
    name_key: Mapped[str] = mapped_column(String(300), index=True)
    birth_year: Mapped[Optional[int]]
    death_year: Mapped[Optional[int]]
    country: Mapped[Optional[str]] = mapped_column(String(100))
    source_refs: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    stories: Mapped[list["Story"]] = relationship(back_populates="author")


class Story(Base):
    __tablename__ = "stories"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(500))
    title_key: Mapped[str] = mapped_column(String(500), index=True)
    dedupe_key: Mapped[str] = mapped_column(String(600), unique=True)
    author_id: Mapped[Optional[int]] = mapped_column(ForeignKey("authors.id"))
    original_pub_year: Mapped[Optional[int]]
    pub_year_source: Mapped[Optional[str]] = mapped_column(String(300))
    country_of_origin: Mapped[Optional[str]] = mapped_column(String(100))
    publication_country: Mapped[Optional[str]] = mapped_column(String(100))
    language: Mapped[Optional[str]] = mapped_column(String(20))
    categories: Mapped[list] = mapped_column(JSON, default=list)   # discovery categories (Horror, Fantasy, ...)
    subjects: Mapped[list] = mapped_column(JSON, default=list)     # library subject headings, verbatim
    synopsis: Mapped[Optional[str]] = mapped_column(Text)
    synopsis_source: Mapped[Optional[str]] = mapped_column(String(300))
    cover_url: Mapped[Optional[str]] = mapped_column(String(1000))
    cover_note: Mapped[Optional[str]] = mapped_column(String(300))
    audiences: Mapped[list] = mapped_column(JSON, default=list)    # children / adult / short_form / family
    metrics: Mapped[dict] = mapped_column(JSON, default=dict)      # measured only, each {value, source, url, retrieved_at}
    copyright_status: Mapped[str] = mapped_column(String(10), default="GREY", index=True)
    overall_score: Mapped[Optional[float]] = mapped_column(Float, index=True)
    score_provisional: Mapped[bool] = mapped_column(Boolean, default=True)
    franchise_potential: Mapped[Optional[float]] = mapped_column(Float)
    merch_potential: Mapped[Optional[float]] = mapped_column(Float)
    est_production_cost: Mapped[Optional[float]] = mapped_column(Float)
    word_count_est: Mapped[Optional[int]]
    saturation: Mapped[Optional[str]] = mapped_column(String(20))  # low / medium / high adaptation saturation
    pipeline_stage: Mapped[str] = mapped_column(String(40), default="DISCOVERED", index=True)
    approval_state: Mapped[str] = mapped_column(String(30), default="pending")  # pending/approved/rejected/needs_research
    watchlist: Mapped[bool] = mapped_column(Boolean, default=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    discovered_via: Mapped[Optional[str]] = mapped_column(String(100))
    discovered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    author: Mapped[Optional[Author]] = relationship(back_populates="stories")
    editions: Mapped[list["Edition"]] = relationship(back_populates="story", cascade="all, delete-orphan")


class Edition(Base):
    __tablename__ = "editions"
    __table_args__ = (UniqueConstraint("source", "source_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    story_id: Mapped[int] = mapped_column(ForeignKey("stories.id", ondelete="CASCADE"), index=True)
    source: Mapped[str] = mapped_column(String(60))
    source_id: Mapped[str] = mapped_column(String(200))
    title: Mapped[str] = mapped_column(String(500))
    pub_year: Mapped[Optional[int]]
    language: Mapped[Optional[str]] = mapped_column(String(20))
    translators: Mapped[list] = mapped_column(JSON, default=list)   # [{name, birth_year, death_year}]
    illustrators: Mapped[list] = mapped_column(JSON, default=list)
    identifiers: Mapped[dict] = mapped_column(JSON, default=dict)   # gutenberg, ia, olid, oclc, isbn, lccn, htid
    url: Mapped[Optional[str]] = mapped_column(String(1000))
    source_flags: Mapped[dict] = mapped_column(JSON, default=dict)  # e.g. {"gutenberg_copyright": false}
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    story: Mapped[Story] = relationship(back_populates="editions")


class SourceDocument(Base):
    __tablename__ = "source_documents"
    id: Mapped[int] = mapped_column(primary_key=True)
    story_id: Mapped[int] = mapped_column(ForeignKey("stories.id", ondelete="CASCADE"), index=True)
    edition_id: Mapped[Optional[int]] = mapped_column(ForeignKey("editions.id", ondelete="SET NULL"))
    source: Mapped[str] = mapped_column(String(60))
    url: Mapped[str] = mapped_column(String(1000))
    fmt: Mapped[str] = mapped_column(String(40))
    char_count: Mapped[Optional[int]]
    local_path: Mapped[Optional[str]] = mapped_column(String(1000))
    excerpt: Mapped[Optional[str]] = mapped_column(Text)
    terms_note: Mapped[Optional[str]] = mapped_column(String(500))
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class JurisdictionRule(Base):
    __tablename__ = "jurisdiction_rules"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(10), unique=True)
    name: Mapped[str] = mapped_column(String(100))
    params: Mapped[dict] = mapped_column(JSON, default=dict)
    summary: Mapped[str] = mapped_column(Text)
    reference_url: Mapped[Optional[str]] = mapped_column(String(500))
    rule_version: Mapped[str] = mapped_column(String(40))


class CopyrightFinding(Base):
    __tablename__ = "copyright_findings"
    id: Mapped[int] = mapped_column(primary_key=True)
    story_id: Mapped[int] = mapped_column(ForeignKey("stories.id", ondelete="CASCADE"), index=True)
    jurisdiction: Mapped[str] = mapped_column(String(10), default="US")
    status: Mapped[str] = mapped_column(String(10))
    confidence: Mapped[str] = mapped_column(String(10))
    summary: Mapped[str] = mapped_column(Text)
    checks: Mapped[list] = mapped_column(JSON, default=list)  # [{factor, result, status, detail, evidence_ids}]
    expires_note: Mapped[Optional[str]] = mapped_column(String(300))
    as_of: Mapped[str] = mapped_column(String(20))
    rule_version: Mapped[str] = mapped_column(String(40))
    determined_by: Mapped[str] = mapped_column(String(60))
    human_reviewed: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class ResearchEvidence(Base):
    __tablename__ = "research_evidence"
    id: Mapped[int] = mapped_column(primary_key=True)
    story_id: Mapped[int] = mapped_column(ForeignKey("stories.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(60))        # publication_date, author_death, rights_flag, trademark, metric...
    claim: Mapped[str] = mapped_column(Text)
    value: Mapped[Optional[str]] = mapped_column(String(500))
    source_name: Mapped[str] = mapped_column(String(120))
    source_url: Mapped[Optional[str]] = mapped_column(String(1000))
    confidence: Mapped[str] = mapped_column(String(10), default="medium")
    retrieved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class IPScore(Base):
    __tablename__ = "ip_scores"
    id: Mapped[int] = mapped_column(primary_key=True)
    story_id: Mapped[int] = mapped_column(ForeignKey("stories.id", ondelete="CASCADE"), index=True)
    total: Mapped[float] = mapped_column(Float)
    weights: Mapped[dict] = mapped_column(JSON)
    dimensions: Mapped[list] = mapped_column(JSON)
    provisional: Mapped[bool] = mapped_column(Boolean, default=True)
    eligible: Mapped[bool] = mapped_column(Boolean, default=False)
    ineligible_reason: Mapped[Optional[str]] = mapped_column(String(300))
    research_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Franchise(Base):
    __tablename__ = "franchises"
    id: Mapped[int] = mapped_column(primary_key=True)
    story_id: Mapped[int] = mapped_column(ForeignKey("stories.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(300))
    concept: Mapped[str] = mapped_column(Text)
    target_audience: Mapped[str] = mapped_column(String(200))
    bible: Mapped[dict] = mapped_column(JSON, default=dict)
    world: Mapped[dict] = mapped_column(JSON, default=dict)
    strategy: Mapped[dict] = mapped_column(JSON, default=dict)
    merchandise: Mapped[list] = mapped_column(JSON, default=list)
    distribution: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(40), default="development")
    generated_by: Mapped[str] = mapped_column(String(60), default="template")
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    characters: Mapped[list["Character"]] = relationship(cascade="all, delete-orphan")
    seasons: Mapped[list["Season"]] = relationship(cascade="all, delete-orphan", order_by="Season.number")


class Character(Base):
    __tablename__ = "characters"
    id: Mapped[int] = mapped_column(primary_key=True)
    franchise_id: Mapped[int] = mapped_column(ForeignKey("franchises.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    role: Mapped[str] = mapped_column(String(100))
    source_basis: Mapped[str] = mapped_column(Text)   # which PD source element it derives from
    original_elements: Mapped[str] = mapped_column(Text)  # what is new & ownable
    design_brief: Mapped[str] = mapped_column(Text)
    reference_prompt: Mapped[str] = mapped_column(Text)
    consistency: Mapped[dict] = mapped_column(JSON, default=dict)
    approval_status: Mapped[str] = mapped_column(String(20), default="draft")


class Season(Base):
    __tablename__ = "seasons"
    id: Mapped[int] = mapped_column(primary_key=True)
    franchise_id: Mapped[int] = mapped_column(ForeignKey("franchises.id", ondelete="CASCADE"), index=True)
    number: Mapped[int] = mapped_column(Integer, default=1)
    title: Mapped[str] = mapped_column(String(300))
    synopsis: Mapped[str] = mapped_column(Text)
    episode_count: Mapped[int] = mapped_column(Integer, default=18)
    aspect: Mapped[str] = mapped_column(String(10), default="9:16")
    status: Mapped[str] = mapped_column(String(40), default="outline")
    continuity: Mapped[dict] = mapped_column(JSON, default=dict)

    episodes: Mapped[list["Episode"]] = relationship(cascade="all, delete-orphan", order_by="Episode.number")


class Episode(Base):
    __tablename__ = "episodes"
    id: Mapped[int] = mapped_column(primary_key=True)
    season_id: Mapped[int] = mapped_column(ForeignKey("seasons.id", ondelete="CASCADE"), index=True)
    number: Mapped[int]
    title: Mapped[str] = mapped_column(String(300))
    logline: Mapped[str] = mapped_column(Text)
    beats: Mapped[dict] = mapped_column(JSON, default=dict)     # hook / conflict / development / ending
    script: Mapped[list] = mapped_column(JSON, default=list)    # scenes [{scene, duration, shot, camera, sound, lines:[{speaker,line}]}]
    prompts: Mapped[dict] = mapped_column(JSON, default=dict)   # scene prompts per platform
    thumbnail_prompt: Mapped[Optional[str]] = mapped_column(Text)
    caption: Mapped[Optional[str]] = mapped_column(Text)
    duration_sec: Mapped[int] = mapped_column(Integer, default=90)
    status: Mapped[str] = mapped_column(String(40), default="outline")  # outline/scripted/prompted/in_production/rendered/qc_passed/distribution_approved
    generated_by: Mapped[str] = mapped_column(String(60), default="template")


class ProductionAsset(Base):
    __tablename__ = "production_assets"
    id: Mapped[int] = mapped_column(primary_key=True)
    franchise_id: Mapped[int] = mapped_column(ForeignKey("franchises.id", ondelete="CASCADE"), index=True)
    episode_id: Mapped[Optional[int]] = mapped_column(ForeignKey("episodes.id", ondelete="CASCADE"))
    character_id: Mapped[Optional[int]] = mapped_column(ForeignKey("characters.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(40))       # character_design / storyboard / render / prompt_package
    platform: Mapped[str] = mapped_column(String(60))   # openart / higgsfield / generic
    prompt: Mapped[str] = mapped_column(Text)
    url: Mapped[Optional[str]] = mapped_column(String(1000))
    status: Mapped[str] = mapped_column(String(20), default="pending_review")  # pending_review/approved/rejected/revise
    version: Mapped[int] = mapped_column(Integer, default=1)
    notes: Mapped[Optional[str]] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AgentTask(Base):
    __tablename__ = "agent_tasks"
    id: Mapped[int] = mapped_column(primary_key=True)
    agent_code: Mapped[str] = mapped_column(String(10), index=True)
    task_type: Mapped[str] = mapped_column(String(60))
    target_type: Mapped[Optional[str]] = mapped_column(String(40))
    target_id: Mapped[Optional[int]]
    dedupe_key: Mapped[str] = mapped_column(String(300), index=True)
    status: Mapped[str] = mapped_column(String(20), default="queued", index=True)  # queued/running/done/failed/blocked/cancelled
    priority: Mapped[int] = mapped_column(Integer, default=5)
    params: Mapped[dict] = mapped_column(JSON, default=dict)
    result: Mapped[dict] = mapped_column(JSON, default=dict)
    error: Mapped[Optional[str]] = mapped_column(Text)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    tokens_in: Mapped[int] = mapped_column(Integer, default=0)
    tokens_out: Mapped[int] = mapped_column(Integer, default=0)
    cost_usd: Mapped[float] = mapped_column(Float, default=0.0)
    requested_by: Mapped[str] = mapped_column(String(60), default="system")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True))


class FinancialProjection(Base):
    __tablename__ = "financial_projections"
    id: Mapped[int] = mapped_column(primary_key=True)
    franchise_id: Mapped[Optional[int]] = mapped_column(ForeignKey("franchises.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(200))
    assumptions: Mapped[dict] = mapped_column(JSON)
    results: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Approval(Base):
    __tablename__ = "approvals"
    id: Mapped[int] = mapped_column(primary_key=True)
    target_type: Mapped[str] = mapped_column(String(40))
    target_id: Mapped[int]
    gate: Mapped[str] = mapped_column(String(40))   # copyright / ip / production / distribution / asset / override
    decision: Mapped[str] = mapped_column(String(30))  # approved / rejected / needs_research / submitted / override
    reason: Mapped[Optional[str]] = mapped_column(Text)
    decided_by: Mapped[str] = mapped_column(String(60), default="human")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class ActivityLog(Base):
    __tablename__ = "activity_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    level: Mapped[str] = mapped_column(String(10), default="info")
    agent_code: Mapped[Optional[str]] = mapped_column(String(10))
    event_type: Mapped[str] = mapped_column(String(60), index=True)
    message: Mapped[str] = mapped_column(Text)
    data: Mapped[dict] = mapped_column(JSON, default=dict)


class ToolCallLog(Base):
    __tablename__ = "tool_call_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    tool: Mapped[str] = mapped_column(String(80), index=True)
    caller: Mapped[str] = mapped_column(String(60))
    input: Mapped[dict] = mapped_column(JSON, default=dict)
    ok: Mapped[bool] = mapped_column(Boolean)
    output_summary: Mapped[Optional[str]] = mapped_column(Text)
    error: Mapped[Optional[str]] = mapped_column(Text)
    duration_ms: Mapped[int] = mapped_column(Integer, default=0)
    tokens_in: Mapped[int] = mapped_column(Integer, default=0)
    tokens_out: Mapped[int] = mapped_column(Integer, default=0)
    cost_usd: Mapped[float] = mapped_column(Float, default=0.0)


class Collection(Base):
    __tablename__ = "collections"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200), unique=True)
    story_ids: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Setting(Base):
    __tablename__ = "settings"
    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[Any] = mapped_column(JSON)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
