# AWS Amplify Hosting

ArenaX uses [Amplify Hosting compute for Next.js SSR](https://docs.aws.amazon.com/amplify/hosting/userguide/deploy-nextjs-app.html) with the `WEB_COMPUTE` platform. The checked-in `amplify.yml` installs dependencies with Corepack and builds the Next.js app into `.next`. API routes use the Node.js runtime.

## Before deploying

- Connect the repository to an Amplify Hosting app and select the deployment branch. Review AWS pricing before creating resources.
- Provide a PostgreSQL database. The project design uses Neon. Run the reviewed migration against the intended database from a trusted environment before serving requests.
- Create an encrypted AWS Systems Manager Parameter Store parameter containing a JSON object with `DATABASE_URL`, `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, and `EMAIL_FROM`. Include UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN for holds, and RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET for payments. Never commit the values.
- Attach a compute role to the Amplify app with permission to read that specific parameter using `ssm:GetParameter`. If using a customer managed KMS key, grant `kms:Decrypt` for that key as well.
- Set `ARENA_SECRET_PARAMETER` in Amplify to the parameter name and `BETTER_AUTH_URL` to the full HTTPS origin of the deployed app. These two nonsecret settings are copied to the Next.js server configuration during the build. Set the correct AWS region for the parameter and role.
- Deploy the branch and check `/api/v1/health` for the server, `/api/v1/health/ready` for PostgreSQL connectivity, and `/api/v1/matches` for catalog access. Configure the final domain and update the auth URL if it changes.

The server reads the encrypted parameter on first use and caches it for the life of the compute instance. After rotating secrets, redeploy or recycle compute instances to pick up the new values. Avoid putting secret values in build variables or build artifacts.

This repository does not provision AWS resources. Configure and exercise the signed webhook on staging before accepting payments.

For V2, set `ARENAX_MAINTENANCE_TOKEN` in the runtime secret parameter.
Run `pnpm booking:maintain` every minute from an existing trusted scheduler
configured with the same token and the app's HTTPS origin. The scheduler
advances offers and submits outstanding cancellation refunds.
