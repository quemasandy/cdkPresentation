import 'dotenv/config';
import * as cdk from 'aws-cdk-lib';
import { MainStack } from './stacks/main-stack';

const requiredEnvVars = ['AWS_ACCOUNT', 'AWS_REGION', 'AWS_ENV', 'AWS_BUCKET_DEPLOY'];
const missingVars = requiredEnvVars.filter(v => !process.env[v]);
if (missingVars.length > 0) {
  console.error('Variables faltantes:', missingVars);
  process.exit(1);
}

const app = new cdk.App();

cdk.Tags.of(app).add('Environment', process.env.AWS_ENV!);
cdk.Tags.of(app).add('Project', 'ecommerce-platform');
cdk.Tags.of(app).add('ManagedBy', 'serverless-framework');

new MainStack(app, 'EcommerceOrdersApiStack', {
  stackName: `ecommerce-orders-api-${process.env.AWS_ENV!}`,
  env: {
    account: process.env.AWS_ACCOUNT!,
    region: process.env.AWS_REGION!,
  },
  stage: process.env.AWS_ENV!,
  bucketDeploy: process.env.AWS_BUCKET_DEPLOY!,
});

app.synth();
