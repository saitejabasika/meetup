from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Person(Model):
    name: str = Field(min_length=1, max_length=80)
    role: str = Field(default="", max_length=80)
    company: str = Field(default="", max_length=100)


class Event(Model):
    title: str = Field(min_length=1, max_length=160)
    contact_id: str
    starts: datetime
    minutes: int = Field(default=30, ge=5, le=480)
    objective: str = Field(default="", max_length=600)

    @field_validator("starts")
    @classmethod
    def local_only(cls, value):
        if value.tzinfo:
            raise ValueError("Provide a local time.")
        return value


class Notes(Model):
    notes: str = Field(min_length=3, max_length=18000)
    use_ai: bool = True


class Evidence(Model):
    text: str
    quote: str


class Promise(Evidence):
    owner: str
    due: str | None

    @field_validator("due")
    @classmethod
    def iso_date(cls, value):
        if value and date.fromisoformat(value).isoformat() != value:
            raise ValueError("Use a YYYY-MM-DD deadline.")
        return value or None


class Extraction(Model):
    summary: str
    decisions: list[Evidence]
    preferences: list[Evidence]
    promises: list[Promise]
    questions: list[str]


class Confirmation(Notes):
    facts: Extraction
    remember: bool = False
    completed: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def source_check(self):
        f = self.facts
        if not f.summary or len(f.summary) > 2000:
            raise ValueError("Provide a brief summary.")
        items = f.promises + f.decisions + f.preferences
        if len(items) > 30 or len(f.questions) > 12 or any(len(q) > 500 for q in f.questions):
            raise ValueError("Too many extracted items.")
        for item in items:
            if not item.text or not item.quote or item.quote not in self.notes:
                raise ValueError("Every item needs an exact quote from the original notes.")
            if len(item.text) > 500 or len(item.quote) > 1200:
                raise ValueError("Shorten the action or supporting quote.")
        if any(not p.owner or len(p.owner) > 80 for p in f.promises):
            raise ValueError("A commitment needs an owner. Use Unknown if needed.")
        if len({p.text.casefold() for p in f.promises}) != len(f.promises):
            raise ValueError("Remove duplicate promises before saving.")
        return self


class TaskChange(Model):
    status: Literal["pending", "completed", "cancelled"]


StyleName = Literal["Concise", "Detailed", "Action-first"]


class Style(Model):
    style: StyleName


class Prep(Style):
    memory: bool = True
    live: bool = True


class Draft(Model):
    opening: str
    points: list[str]
    questions: list[str]
