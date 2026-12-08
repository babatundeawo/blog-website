# Deployment guide

## One-time set-up
1. Create a **public** repository on github.com (GitHub Free needs public for Pages), e.g. `blog-website`. Do not add a README.
2. In **GitHub Desktop**: File > Clone repository > pick it > Clone.
3. In File Explorer: View > Show > **Hidden items** (so the `.github` folder is visible).
4. Extract the ZIP **into the cloned folder** so `index.html` sits directly inside it. Check that `.github` exists.
5. In GitHub Desktop write this summary and click **Commit to main**, then **Push origin**:

```
Add Inkwell blog website
```
6. On GitHub: **Settings > Pages > Source > GitHub Actions**.
7. Complete [FIREBASE_SETUP.md](FIREBASE_SETUP.md). The first deployment fails with a clear "Missing GitHub secret" message until the secrets exist; that is expected.
8. Settings > Code security: turn on **Dependabot alerts**, **Secret scanning** and **Push protection**.

## Check a deployment
Open the **Actions** tab. Green tick = live. Red cross = open the run and read the red line; it names the problem.

## Update content later
Edit files in the folder, then in GitHub Desktop: write a short summary > **Commit to main** > **Push origin**. The site redeploys automatically.

## Roll back
On GitHub open **Commits**, click the bad commit, **Revert**, then merge the pull request it creates.

## Custom domain
Settings > Pages > Custom domain. Add the DNS records GitHub shows at your domain provider. Then add a repository **variable** (Settings > Secrets and variables > Actions > Variables) named `BASE_PATH` with value `/` and add the domain to Firebase Authorized domains.

## Honest limits
GitHub Pages cannot set HTTP security headers, so a Content Security Policy is set with a meta tag. Article links use `#/post/...` addresses, so they are not individually indexed like static pages. The Pages site has no pull-request preview. Images are linked by https address (Firebase Storage is not used, to stay on the free plan).
