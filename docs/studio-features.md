# DEX AI STUDIOS · 1.3.0 feature index

## Navigate and personalize

1. **Quick switcher:** Ctrl+K searches pages and saved session titles, including archived sessions. Enter selects the first match; Escape dismisses.
2. **Focus mode:** the top-bar Focus button hides the navigation rail until you exit.
3. **Compact spacing:** Settings reduces navigation and transcript padding.
4. **High contrast:** increase control outlines and text contrast.
5. **Code wrapping:** wrap wide code blocks instead of scrolling horizontally.
6. **Reduced motion:** suppress page transitions and workbench animation.
7. **Ctrl+Enter to send:** opt in to multiline-first composition in Home and Chat.
8. **Large interface text:** enlarge inherited workbench text without changing Windows scaling.

## Compose and review

9. **Home draft recovery:** return to Home in the same window to recover unsent prompt text. Attachment contents are not cached.
10. **Composer counter:** see the character count in Chat.
11. **Find in transcript:** filter message text within the open conversation.
12. **Speaker filter:** show only user or assistant messages without changing history.
13. **Copy transcript:** copy the whole conversation as Markdown.
14. **Jump to composer:** move from transcript tools to the input in long chats.
15. **Turn duration:** see measured end-to-end time for the last completed turn in this session.
16. **Usage receipt:** see tokens reported by the provider, or “usage not reported.”
17. **Progressive stream rendering:** show the first delta immediately, coalesce later updates per animation frame and format the completed message as Markdown. This reduces rendering work, not model inference time.

## Providers and integrations

18. **DEX DEV AI preset:** AI Models → DEX DEV AI → Use Nemotron preset selects `http://127.0.0.1:3000/v1`. Discover models to check the service.
19. **Model alias:** `dexdevai/nemotron` resolves to `nvidia/nemotron-3.5-lightning-30b-a3b` for inference and inspection with this provider.
20. **Endpoint-bound environment key:** `DEX_DEV_AI_KEY` is read in the main process only for the preset URL when no saved key overrides it.
21. **Provider diagnostics:** discovery and streamed HTTP errors distinguish authentication, missing endpoint/model, rate limiting, timeout and service errors.
22. **Active MCP sessions:** reopen MCP Servers to see the main process's current connections and select one without reconnecting. Transport closure removes it from the list.
23. **Authenticated HTTP MCP:** use a JSON configuration with `url` and `bearerEnv` (the name of the server's token environment variable). Relaunch DEX after setting that variable. No token is stored in the bookmark.

## Developer Bench

Select **Developer Bench** or find it with Ctrl+K. These operations run locally without an AI provider. Paste input, run, inspect and copy the result.

24. Format and validate JSON.
25. Extract a nested JSON value by JSON Pointer.
26. Parse CSV into JSON rows, including quoted fields and embedded newlines.
27. Inspect a URL's components and repeated query parameters.
28. Encode UTF-8 text to Base64.
29. Decode Base64 to UTF-8, rejecting invalid text.
30. Calculate a SHA-256 text digest.
31. Convert Unix seconds or 13-digit milliseconds to UTC.
32. Generate up to 1,000 UUIDs.
33. Deduplicate lines, preserving first occurrence order.
34. Count Unicode word frequencies.
35. Calculate the contrast ratio of two hex colors and check WCAG AA normal-text contrast.
