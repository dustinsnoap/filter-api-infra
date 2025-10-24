// =======================================================
// Reusable helpers for API Gateway HTTP APIs
// =======================================================

import { RemovalPolicy } from 'aws-cdk-lib';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as apigwIntegrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';

// =======================================================
// Types
// =======================================================

export interface HttpApiOptions {
  apiName?: string;
  cors?: apigwv2.CorsPreflightOptions;
  enableAccessLogs?: boolean;                // default: true
  accessLogRetention?: logs.RetentionDays;   // default: TWO_WEEKS
  accessLogRemovalPolicy?: RemovalPolicy;    // default: DESTROY
  stageName?: string;                        // default: '$default'
  accessLogFormat?: string;                  // optional JSON string
}

export type RouteSpec = {
  path: string;
  methods: apigwv2.HttpMethod[];
  // Either provide a Lambda (we'll wrap it) or a prebuilt integration
  integration: lambda.IFunction | apigwv2.HttpRouteIntegration; // <-- from aws-apigatewayv2
  authorizer?: apigwv2.IHttpRouteAuthorizer;
};

// =======================================================
// API Creation Helper
// =======================================================

export function createHttpApi(
  scope: Construct,
  id: string,
  options: HttpApiOptions = {}
): {
  api: apigwv2.HttpApi;
  stage?: apigwv2.CfnStage;
  logGroup?: logs.LogGroup;
} {
  const enableLogs = options.enableAccessLogs ?? true;
  const stageName = options.stageName ?? '$default';

  const api = new apigwv2.HttpApi(scope, id, {
    apiName: options.apiName,
    corsPreflight: options.cors,
    createDefaultStage: !enableLogs, // if logging, we define stage ourselves
  });

  if (!enableLogs) return { api };

  const logGroup = new logs.LogGroup(scope, `${id}AccessLogs`, {
    retention: options.accessLogRetention ?? logs.RetentionDays.TWO_WEEKS,
    removalPolicy: options.accessLogRemovalPolicy ?? RemovalPolicy.DESTROY,
  });

  const defaultLogFormat = JSON.stringify({
    requestId: "$context.requestId",
    httpMethod: "$context.httpMethod",
    path: "$context.path",
    status: "$context.status",
    ip: "$context.identity.sourceIp",
    ua: "$context.identity.userAgent",
    requestTime: "$context.requestTime",
    protocol: "$context.protocol",
    responseLength: "$context.responseLength",
    integrationError: "$context.integrationErrorMessage",
  });

  const stage = new apigwv2.CfnStage(scope, `${id}Stage`, {
    apiId: api.apiId,
    stageName,
    autoDeploy: true,
    accessLogSettings: {
      destinationArn: logGroup.logGroupArn,
      format: options.accessLogFormat ?? defaultLogFormat,
    },
  });

  return { api, stage, logGroup };
}

// =======================================================
// Route Helper
// =======================================================

export function addHttpRoutes(
  api: apigwv2.HttpApi,
  scope: Construct,
  idPrefix: string,
  routes: RouteSpec[],
): void {
  routes.forEach((r, i) => {
    // If it's a Lambda, wrap with HttpLambdaIntegration; else assume it's an HttpRouteIntegration
    const integ =
      'functionArn' in r.integration || 'grantInvoke' in r.integration
        ? new apigwIntegrations.HttpLambdaIntegration(
            `${idPrefix}Integ${i}`,
            r.integration as lambda.IFunction
          )
        : (r.integration as apigwv2.HttpRouteIntegration);

    api.addRoutes({
      path: r.path,
      methods: r.methods,
      integration: integ,
      authorizer: r.authorizer,
    });
  });
}