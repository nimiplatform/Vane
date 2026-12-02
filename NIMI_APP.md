# Vane

Research questions across the web and your own documents, verify answers through clickable source citations, and revisit saved threads in your private Library. Adapted from the open-source [ItzCrazyKns/Vane](https://github.com/ItzCrazyKns/Vane) project (MIT license) for Nimi.

## What you can do

- **Multi-source web research**: Query Web, Academic, and Social sources through your configured SearxNG server using Speed, Balanced, or Quality research modes.
- **Document upload and retrieval**: Attach PDF, DOCX, or plain-text files (up to 20 MiB each, up to 20 selected documents), index them with your Nimi embedding model, and ask grounded questions.
- **Inline citation verification**: Open web source cards and external links directly, or click numbered document citations to inspect the exact retrieved passage in place.
- **Library and export**: Return to saved conversations in Library and export threads—with source links and uploaded-document passages—to Markdown or PDF.

## Get started

1. Open **Vane** from Nimi Home on your Windows or Apple Silicon Mac PC.
2. Open **Settings → AI models** and choose a Nimi **text generation** configuration that supports tool calls and structured output. Document indexing and search ranking also require a **text embedding** model.
3. For web research, open **Settings → Search**, enter a SearxNG service address that supports JSON queries, run **Test connection**, and save. Vane does not bundle a SearxNG server or supply a default public endpoint.
4. On the home screen, choose your search sources and research mode, optionally attach documents, and submit a question.

## Use Web and Android with your PC workspace

- Keep **PC Vane 0.1.10 or later** running from Nimi Home on your primary PC; the PC manages research, document indexing and saved chats. Models execute on the selected local or cloud route.
- Open the hosted Web companion from **Open in browser** on the [Nimi App Storefront](https://nimi.ai/apps/vane) or directly at [vane.nimi.xyz](https://vane.nimi.xyz/), and sign in with the same Nimi account.
- On first use, confirm `https://vane.nimi.xyz` in PC Home, then open **Integrations → Vane PC research workspace** to grant the research operations you want the browser to use.
- From Web, open **Settings → AI models** to apply the models selected on this device or save text and embedding models for Vane. Web and PC Vane use the configuration for your current Nimi account. Set the SearxNG service address on the PC. Search queries go to that service; only its configured status is shared with Web.
- Web can run searches, upload documents, inspect citations, stop active research, reopen saved Library chats, and export results. Research preferences are shared with the PC workspace, and granting library access exposes saved chats and retrieved document passages to that approved client.
- Disconnecting or reloading the browser does not cancel or replay a submitted research request. While signed in, refresh the page and open Library to read the saved result. During a temporary disconnect you can keep editing your draft. Use the connection control to reconnect or sign out of Vane; signing out clears the open workspace.
- The Android build is currently a local preview rather than a public release. It connects to the same running PC workspace with its own source confirmation, keeps selected files and draft questions across the system file picker, uses **Upload to PC** before submission, and saves exports through the system file dialog.

## Data handling and limitations

- **Where data goes**: Saved chats, uploaded documents, and search settings are stored in Nimi-managed App storage on your PC. Web search queries are sent to your configured SearxNG service. Prompts, tool inputs, and retrieved passages follow your selected Nimi Local or Cloud model route.
- **Progress and interruption**: You can stop an active research run at any time. Leaving and reopening a chat while PC Vane stays running observes live progress without repeating tools. Closing PC Vane interrupts unfinished requests and does not resume them automatically on restart. Temporary uploads and large response transfers expire after 30 minutes or when PC Vane exits.
- **Embedding model changes**: Changing the text generation model does not require re-uploading files. If you change the embedding model, remove old attachments and upload them again to rebuild their indexes.
- **Known limits**: Search services may fail or return incomplete results, and citations exist to inspect evidence rather than guarantee factual accuracy. Markdown exports include uploaded file names and retrieved passages; PDF export is text-only, and rich-layout or non-Latin PDF rendering has not been verified. Read-aloud depends on OS or browser speech synthesis support. Unsaved drafts are not guaranteed across full restarts.

## Help and feedback

Report bugs or integration issues at [github.com/nimiplatform/Vane/issues](https://github.com/nimiplatform/Vane/issues) with the App version, failed action, Nimi Runtime status, and error message. Remove credentials, session tokens, private documents, and private search queries before sharing logs.
