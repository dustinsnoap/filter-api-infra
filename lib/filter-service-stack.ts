// =======================================================
// Top-level CDK stack wiring together Lambda, API Gateway,
// and DynamoDB using standardized builder functions.
// =======================================================

import { Stack, StackProps, RemovalPolicy } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';

// =======================================================
// Builders
// =======================================================
import { createLambda } from './builders/lambda';
import { RouteSpec, createHttpApi, addHttpRoutes } from './builders/apigateway';
import { createDynamoTable, bindTable } from './builders/dynamodb';

// =======================================================
// Filter Service Stack
// =======================================================

export class FilterServiceStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    // =======================================================
    // Lambda Function
    // =======================================================
    const lambdaFunction = createLambda(this, 'FilterFn', {
      handler: 'com.fezzlerstudios.filterservice.handler.FilterHandler::handleRequest',
      jarPath: '../service/filter-service/target/service-jar-with-dependencies.jar',
      memoryMegabytes: 256,                    // default memory
      timeoutSeconds: 10,                      // short runtime
      logRetentionDays: logs.RetentionDays.TWO_WEEKS,
      // environment: { CONFIG_TTL_SECONDS: '600' }, // optional static env vars
    });

    // =======================================================
    // DynamoDB Table
    // =======================================================
    const dynamodbTable = createDynamoTable(this, 'UsageTable', {
      tableName: 'filter-service-usage',
      billingMode: undefined,  // PAY_PER_REQUEST default
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'sk', type: dynamodb.AttributeType.STRING },
      timeToLiveAttribute: 'ttl',              // daily expiry support
      removalPolicy: RemovalPolicy.DESTROY,   // auto-cleanup on destroy
      pointInTimeRecovery: false,
    });

    // Grant Lambda full access to the table and inject table name as env var
    bindTable(dynamodbTable, lambdaFunction, {
      access: 'readWrite',
      varName: 'USAGE_TABLE',
    });

    // =======================================================
    // HTTP API
    // =======================================================
    const { api } = createHttpApi(this, 'FilterApi', {
      apiName: 'filter-service-http',
      enableAccessLogs: true,                                 // enable access logging
      accessLogRetention: logs.RetentionDays.TWO_WEEKS,       // default retention
      accessLogRemovalPolicy: RemovalPolicy.DESTROY,          // destroy with stack
      stageName: '$default',
    });

    // =======================================================
    // Routes
    // =======================================================
    const routes: RouteSpec[] = [
      { path: '/filter', methods: [apigwv2.HttpMethod.POST], integration: lambdaFunction },
      { path: '/health', methods: [apigwv2.HttpMethod.GET], integration: lambdaFunction },
    ];

    // Attach routes to API
    addHttpRoutes(api, this, 'Filter', routes);
  }
}