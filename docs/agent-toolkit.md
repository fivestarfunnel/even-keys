# The Agent Toolkit for AWS

Even Keys was written with Claude Code, then put on AWS Amplify with the [Agent Toolkit for AWS](https://docs.aws.amazon.com/agent-toolkit/latest/) installed.

- The **aws-amplify** skill was read before any cloud command was run. It set the order of work: tests, a preview deployment, a live test against the preview, then production.
- The toolkit also adds the `aws-mcp` server, which lets the agent look things up in the AWS documentation.

What `aws agent-toolkit list-installed-skills` reported on 24 December 2026:

- `amazon-bedrock`
- `aws-ai-ml`
- `aws-amplify` (used here)
- `aws-app-monetization`
- `aws-auth`
- `aws-billing-and-cost-management`
- `aws-cdk`
- `aws-cdk-blocks`
- `aws-cloudformation`
- `aws-compute`
- `aws-containers`
- `aws-database`
- `aws-deployment`
- `aws-iam`
- `aws-investigation`
- `aws-messaging-and-streaming`
- `aws-networking`
- `aws-observability`
- `aws-sdk-usage`
- `aws-security`
- `aws-serverless`
- `aws-storage`
- `aws-well-architected-review`
- `launch-with-aws`
- `ocr-document-processing-skill`
- `signing-in-to-aws`
