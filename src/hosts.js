import * as fs from "node:fs";
import * as path from "node:path";

export const netlify = {
	name: "Netlify",
	detect: () => process.env.NETLIFY === "true",
	symlinks: false,
	redirects: true,
	hooks: {
		["create-aliases-end"] () {
			let aliasEntries = Object.entries(this.toAlias);
			if (aliasEntries.length === 0) {
				return;
			}

			// Netlify doesn't support symlinks, so aliases become redirect rules.
			// Rules match URLs, so both the file and the paths in it are relative to the publish dir,
			// e.g. /child/client_modules/foo/* /child/client_modules/foo@1.0.0/:splat 302
			let { root } = this;
			let url = p => "/" + path.relative(root, p);

			if (url(this.dir).startsWith("/..")) {
				this.warn(
					`${this.dir} is outside the web root (${root || "."}), so its redirect rules cannot match any URL. Set the root option.`,
				);
			}

			let redirects = aliasEntries
				.map(
					([aliasPath, target]) =>
						`${url(aliasPath)}/* ${url(path.join(path.dirname(aliasPath), target))}/:splat 302`,
				)
				.join("\n");

			let file = path.join(root, "_redirects");
			// The publish dir may not exist yet: nudeps can run before the build that fills it
			fs.mkdirSync(path.resolve(root), { recursive: true });
			// Existing rules may not end with a newline, which would merge them with the first generated rule.
			fs.appendFileSync(file, `\n${redirects}\n`);
			this.info(`Wrote ${aliasEntries.length} alias redirects to ${file}`);
		},
	},
};

export const vercel = {
	name: "Vercel",
	detect: () => process.env.VERCEL === "1",
	// Identify a Vercel project outside its builds, where `VERCEL` is unset (e.g. `nudeps install`)
	configFiles: ["vercel.json", ".vercel/project.json"],
	// Serves directory symlinks inside the output dir (#182)
	symlinks: true,
	redirects: true,
	// Vercel runs `npm install`, and so the nudeps hooks, only with a build step (#182)
	scripts: { build: "nudeps" },
};

export const amplify = {
	name: "AWS Amplify",
	detect: () => Boolean(process.env.AWS_APP_ID),
	// Serves directory symlinks, even ones pointing outside the output dir (#182)
	symlinks: true,
	redirects: true, // Only via the console or API, not a file nudeps could write
};

export const cloudflare = {
	name: "Cloudflare",
	detect: () => process.env.CF_PAGES === "1",
	// Serves directory symlinks inside the output dir, so aliases need no redirects
	symlinks: true,
	redirects: true,
};

export const apache = ({ root, file = ".htaccess" } = {}) => ({
	name: "Apache",
	symlinks: true, // TODO detect FollowSymLinks
	redirects: true,
});

export const gitHubPages = {
	name: "GitHub Pages",
	detect: () => process.env.GITHUB_ACTIONS === "true" && process.env.GITHUB_REPOSITORY,
	// Publishes each symlink as a copy of its target (`tar --dereference` in actions/upload-pages-artifact)
	symlinks: true,
	redirects: false, // Can hack them with 404.html but too far reaching for Nudeps to do by default.
};
