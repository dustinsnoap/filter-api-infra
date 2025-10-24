#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { FilterServiceStack } from '../lib/filter-service-stack';

const app = new cdk.App();
new FilterServiceStack(app, 'FilterServiceStack', {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION },
});
