This plan describes a new command for pulling and analyzing Auth0 tenant logs. There will need to be a new entity that we can work with but we won't be saving logs to the tenant folder. Instead, the commands here will pull down and run analysis on logs, with an option to save them to a folder.

- This should be its own command
- Start with a search interface for logs, using flags for log type, username, limit, and days ago
- We should merge this command into the package - /Users/joshcanhelp/Code/aid-demo-petsmart/scripts/adaptive-mfa-logs. This gives a good example of what we're trying to do here.
- Saving logs should go to a gitignored folder in the project (see the gitignore file for init) by default, or a folder indicated in the project .auth0vant.json file. Logs commands should prompt the user whether the downloaded logs should be saved or not.