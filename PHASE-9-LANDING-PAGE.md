# Phase 9: SyncApply Landing Page

> **Status:** ✅ Complete

## Overview
To drive extension installs and showcase the product's value proposition, we require a standalone, highly aesthetic landing page. The goal is to provide a "Wow" factor immediately upon load.

## Architecture & Tech Stack
To maximize performance and keep things lightweight, the landing page is built using **Vanilla Web Technologies** (HTML5, Vanilla CSS3, Vanilla JS). 

## Design Language
*   **Theme:** Deep Dark Mode (`#09090b`), exactly matching the extension's minimal UI.
*   **Brand Color:** Indigo (`#6366f1`), used sparingly for primary Call-To-Action buttons and glows to attract the eye.
*   **Hero Visual:** Features a high-end 3D CSS transformed document (`perspective`, `rotateX`) simulating the AI scanning and autofilling a resume in real-time.
*   **Micro-interactions:** Tooltips floating asynchronously around the main visual using CSS `@keyframes`, establishing a dynamic, "smart" feel.

## Milestones
- [x] Integrate a waitlist/email capture form (localStorage stub, ready for Supabase integration).
- [ ] Add the actual Chrome Web Store URL to the CTA buttons once published.
- [x] Build out `/pricing` and `/how-it-works` as sections on `index.html`.

