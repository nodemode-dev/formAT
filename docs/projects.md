
## Knowledge search, settings and the library (0.40.0)

- A project can hold up to 500 knowledge files. While they are small, every chat gets them all at its start. Past about 150 KB of files, or more than 12 files, the text files are no longer attached: Claude searches them with project search and reads only the passages it needs, and the reply shows each search. PDFs and images are still attached.
- Settings on the project's page: a model for every chat in the project (or the chat's own) and memory on or off for its chats. `project.settings` also takes an effort and connectors to keep off.
- Library on the project's page lists what the project's chats made: artifacts and the files in each chat's folder. The + beside one adds it to the project's knowledge (a page as .html, a document or deck as .md, a sheet as .csv).
