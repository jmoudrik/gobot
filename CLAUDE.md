# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Gobot is a Discord bot for the Czech Go (board game) community. It monitors external sources for new content and posts updates to Discord channels. It also provides daily summaries of active Discord threads using Claude AI.

## Common Commands

```bash
source config.sh && npm start     # run the bot (from a scratch directory if you do not want its files here)
npm run deploy-commands           # register slash commands with Discord
npm run lint
```

**WARNING: This repo is public on GitHub.** Never commit secrets (tokens, API keys), nor anything about
where or how it runs in production (hosts, users, paths, deploy scripts), commit messages included.

### Required Environment Variables

- `AUTH_TOKEN` - Discord bot token
- `DEFAULT_CHANNEL_ID` - Default Discord channel for messages
- `CHANNEL_OVERRIDE` - JSON object mapping sources to specific channels (optional)
- `APP_ID` - Discord application ID
- `GUILD_ID` - Discord server ID
- `ANTHROPIC_API_KEY` - For Claude API (thread summarization)

## Architecture

The bot has two main functions:

### 1. Content Monitoring Pipeline

Fetches content from external sources and posts new items to Discord:

```
feeds/get.js → feeds/diff.js → feeds/fmt.js → posts.js
```

- **get.js**: Fetches and parses source URLs. Contains `sites` object with URL and parser for each source (goweb, egf, omg, k2ss). Exports `getCurrent(key)` to fetch current content.
- **diff.js**: Compares current content against the last seen state (`store.js`). Exports `check(key)` returning items with `flags` array (e.g., 'new', 'updated', 'comments').
- **fmt.js**: Formats diff results as Discord messages/embeds. Exports `fmt(key, deltas)` returning array of formatted messages.
- **posts.js**: Sets up periodic refresh intervals per source. Calls check → fmt → send.

Supported sources:
- `goweb` - goweb.cz articles and comments (1 min interval)
- `egf` - eurogofed.org articles (10 min interval)
- `omg` - YouTube channel RSS feed (1 min interval)
- `k2ss` - gotoeveryone.k2ss.info title updates (60 min interval)

### 2. Thread Summarization

Summarizes active Discord threads daily using Claude:

- **threads.js**: Lists recently active threads, aggregates messages, calls Claude for summaries
- **summarizer.js**: Wrapper around Anthropic API, prompts Claude to summarize thread content in Czech

Thread messages are stored in `gobot.db` (`store.js`).

### Bot Core

- **main.js**: Entry point. Initializes Discord client, loads commands/events from directories, sets up periodic tasks.
- **misc.js**: Utilities for loading modules, channel routing.
- **store.js**: All persistence, built-in `node:sqlite`, `gobot.db` in the working directory.
- **scripts/deploy_commands.js**: Registers slash commands with Discord API.

### Directory Structure

- `src/` - all code; `src/feeds/` is the content pipeline
- `src/commands/` - Slash commands organized by category (e.g., `src/commands/utility/ping.js`)
- `src/events/` - Discord event handlers
- `gobot.db` - in the working directory: feeds' memory and thread messages

## Code Patterns

- ES modules (`"type": "module"` in package.json)
- Commands export `data` (SlashCommandBuilder) and `execute` function
- Events export `data` object with `name`, `once`, and `execute`
- Channel routing via `route(key, kind)` function in src/misc.js
