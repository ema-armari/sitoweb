# wavema.wiki

## Overview

`wavema.wiki` is my personal website and digital zine. Built completely from scratch without frameworks or build tools, it serves as my main corner on the internet—bringing together an overview of who I am, what I'm currently into, my principles around AI and tech stacks, and a portfolio of my projects and photography.

## Stack

- **HTML5** - semantic structure across `/`, `/projects`, `/photos`, `/now`, `/ai`, and `/stack`
- **CSS3** - custom responsive layouts, mobile-first styling, desktop window chrome, and micro-animations
- **Vanilla JavaScript** - zero-dependency photo bento grid, lightbox modal, scroll-up return nudge, and desktop cursor trail
- **Git & GitHub** - version control
- **Proxmox, Ubuntu LXC, Caddy & Cloudflare Tunnel** - self-hosted static deployment

## Features

- **Zine & Terminal Window Aesthetic** - warm cream (`#F5EED1` / `#F8EEC0`), sage green, yellow, and purple palette with uniform pill/card contours, `Bitter` (600) typography, a mobile-first layout, and an `ema@cachyOS` window frame on desktop (`>= 768px`)
- **Home & Navigation** - scrollable pill navigation bar with an overflowing center chess pawn badge, bio card, social links strip, linked interests bar, and quick routes to `/now`, `/ai`, and `/stack`
- **Projects Index & Write-Up Template** - card-based project showcase with justified editorial summaries and a dedicated write-up template for individual case studies
- **Staggered Photo Grid & Scroll Return Nudge** - responsive 2-column (mobile) and 3-column (desktop) masonry-style photo portfolio with subtle hover zoom, lazy loading, and a delayed `return` pill when scrolling back up
- **Interactive `/now` Snapshot** - dedicated status page featuring a continuously spinning vinyl record alongside a book, Rubik's cube, and chess position
- **Tap-to-Enlarge Lightbox** - clean modal viewer for inspecting photos and `/now` illustrations at full scale with click-outside and `Escape` dismissal
- **Tactile Micro-Animations & Accessibility** - swift page transitions, hover and mobile `:active` press states, subtle `#675950` desktop cursor trail, and full `prefers-reduced-motion` support