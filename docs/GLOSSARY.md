# Glossary for Non-Technical & Technical Readers (`GLOSSARY.md`)

Plain-English explanations of terms used throughout LeadPulse documentation and UI.

| Term | Plain-English Meaning |
| --- | --- |
| **Lead** | A prospective customer who expressed interest (via a web form, ad, chat, QR code, or spreadsheet upload). |
| **Lead Source / Channel** | Where a lead came from — for example, your Website Contact Form, Meta Lead Ads, Google Ads, WhatsApp Bot, or a CSV upload. |
| **Webhook** | An automatic HTTP push notification sent by an external service (like Meta or a website form) to LeadPulse the moment a prospect submits their details. |
| **API Key (`x-api-key`)** | A secret password assigned to one Lead Source so external forms/webhooks can securely submit leads without needing a user login. Stored hashed (SHA-256) in PostgreSQL. |
| **Normalization** | Automatically cleaning messy contact data into one consistent format — e.g., trimming spaces, title-casing names, lowercasing emails, and turning `(415) 555-0199` into `+14155550199` (**E.164**). |
| **E.164 Phone Format** | The international standard phone format (`+[country code][number]`, such as `+14155550199`), making duplicate detection reliable across countries. |
| **Deduplication (Dedup)** | Detecting that an incoming lead matches someone already in the system (same normalized email or E.164 phone within the configured **Dedup Window**, default 30 days) and merging the new info into the existing record instead of creating a duplicate. |
| **Round-Robin Assignment** | Automatically rotating new leads evenly across active sales agents (`Liam → Maya → Liam → ...`) unless a source specifies a fixed default owner. |
| **Pipeline Stage (Status)** | Where a lead currently sits in the sales journey: `New` → `Contacted` → `Qualified` → `Converted` (won) or `Lost`. |
| **UTM Parameters** | Tracking tags attached to marketing links (`utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`) that show which ad or campaign generated the lead. |
| **SSE (Server-Sent Events)** | A lightweight one-way live connection from the backend server to your browser (`/api/stream`) so new leads and stage updates appear immediately without refreshing the page. |
| **JWT (JSON Web Token)** | A signed digital session pass returned after signing in, attached automatically to API requests to prove who you are and what role (`admin`, `manager`, `agent`) you have. |
| **RBAC (Role-Based Access Control)** | Permission rules based on user role: `admin` and `manager` can create/edit sources and workspace settings, while `agent` users can manage leads, notes, and pipeline stages. |
| **Migration** | A versioned SQL script (`server/migrations/001_init_schema.sql`) that safely creates or updates database tables and indexes in a repeatable way. |
| **Seed Data** | Realistic sample records (`server/seeds/seed.js`: 4 team members, 5 channels, 300 leads over 12 months) loaded for local development and demos. |
| **Kanban Board** | A visual column-based board where each pipeline stage is a column and reps drag lead cards from left to right as deals progress. |
