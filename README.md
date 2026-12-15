# Bob the Bone Cowboy

A Three.js character with idle animations, voice interaction and camera controls. Run `npm ci` and `npm run dev` and open the /AI-Ghost/ path printed by Vite. Use `npm run build` and `npm run preview` to check the production bundle.

The build bundles Three.js from the lockfile. The import map lets plain static hosting resolve the same modules via jsDelivr. The character and animation files still come from the configured R2 host. If startup fails, check WebGL availability and the model host, then select Try again.

Voice is optional. On supported browsers use Enable mic to start and Turn mic off to stop. Speech recognition may use a browser provider. Voice prompts and responses use the configured Worker. Keep credentials on the server. Ctrl+D toggles camera debug controls once the model loads.
