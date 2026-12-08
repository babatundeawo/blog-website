# Firebase setup (beginner guide)

Firebase is Google's free service that stores your users and articles. You only use the Firebase website and the GitHub website. You never type commands.

**Never share or commit:** passwords, service account files, `.env` files. The four values you copy below are identifiers, not passwords. The security rules protect the data. They still go in GitHub Secrets so they stay out of the code.

## 1. Create the project
1. Open https://console.firebase.google.com and sign in with Google.
2. Click **Create a project** (or **Add project**), name it `inkwell-blog`, continue. Turn Google Analytics off. Click **Create project**, then **Continue**. You should see the project home page.

## 2. Register the web app and copy the config
1. On the project home page click the **web icon `</>`** (or Project settings > Your apps > Web).
2. Nickname `Inkwell`. Leave "Firebase Hosting" **unticked**. Click **Register app**.
3. You will see a block called `firebaseConfig`. Keep this tab open. You need `apiKey`, `authDomain`, `projectId` and `appId`.

## 3. Turn on sign-in
1. Left menu: **Build > Authentication > Get started**.
2. **Sign-in method** tab > **Email/Password** > switch **Enable** on > **Save**.
3. **Settings** tab > **Authorized domains** > **Add domain** and add `YOUR-USERNAME.github.io` (for you: `babatundeawo.github.io`). Add your custom domain too if you use one.

## 4. Create the database
1. Left menu: **Build > Firestore Database > Create database**.
2. Choose **Standard** edition if asked, pick a location near your users (for Nigeria, a Europe location such as `eur3` is a sensible choice), choose **Start in production mode**, click **Create**.
3. Open the **Rules** tab. Delete everything there. Open `firestore.rules` from this repository, copy all of it, paste it, click **Publish**. You should see "Rules published".

## 5. Add the four GitHub Secrets
1. On GitHub open your repository > **Settings > Secrets and variables > Actions > New repository secret**.
2. Create these four, one at a time (name exactly as shown, value from `firebaseConfig`):

```
VITE_FIREBASE_API_KEY      <- apiKey
VITE_FIREBASE_AUTH_DOMAIN  <- authDomain
VITE_FIREBASE_PROJECT_ID   <- projectId
VITE_FIREBASE_APP_ID       <- appId
```

## 6. Deploy
Open the **Actions** tab, click **Deploy to GitHub Pages** > **Run workflow** > **Run workflow**. A green tick means it worked; the live address shows in the `deploy` job.

## 7. Test
Open the site, click **Log in > Create an account**, publish a post, like it, comment on it. Then open the site in a private window, you should be able to read but not write.

## Free-plan limits to watch
Firestore Spark: roughly 50,000 reads, 20,000 writes and 20,000 deletes per day, and 1 GiB stored. Home page loads read up to 100 posts, so a busy site could hit the daily read limit; when exceeded, loading fails until the quota resets. Confirm current numbers in the Firebase pricing page.

## Common errors
- `auth/unauthorized-domain`: add your `github.io` domain in step 3.
- Invalid API key / blank data: a secret is mistyped; re-enter it and re-run the deployment.
- `permission-denied`: rules not published (step 4.3) or you are not logged in.
- Email not verified: check spam; verification is optional for posting.
- Quota exceeded: wait for the daily reset.

## Glossary
**Secret**: a private setting stored in GitHub. **Rules**: Firestore's access-control instructions. **Authorized domain**: a website address Firebase allows to log people in.
