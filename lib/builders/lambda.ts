// =======================================================
// Standardized Lambda Constructor
// =======================================================

import { Duration } from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';

// =======================================================
// Types
// =======================================================

/** Options for creating a Java-based Lambda function. */
export interface LambdaOptions {
  /** Path to the compiled .jar artifact (e.g., 'target/my-lambda.jar'). */
  jarPath: string;
  /** Fully qualified handler string (e.g., 'com.example.Handler::handleRequest'). */
  handler: string;
  /** Memory allocated in MB (default: 512). */
  memoryMegabytes?: number;
  /** Execution timeout in seconds (default: 10). */
  timeoutSeconds?: number;
  /** Environment variables for the Lambda runtime. */
  environment?: Record<string, string>;
  /** CloudWatch log retention period (default: TWO_WEEKS). */
  logRetentionDays?: logs.RetentionDays;
}

// =======================================================
// Lambda Builder
// =======================================================

/**
 * Creates a standardized Java 17 Lambda function with consistent defaults.
 */
export function createLambda(
  scope: Construct,
  id: string,
  options: LambdaOptions
): lambda.Function {
  return new lambda.Function(scope, id, {
    runtime: lambda.Runtime.JAVA_17,
    handler: options.handler,
    code: lambda.Code.fromAsset(options.jarPath),
    memorySize: options.memoryMegabytes ?? 512,
    timeout: Duration.seconds(options.timeoutSeconds ?? 10),
    environment: options.environment,
    logRetention: options.logRetentionDays ?? logs.RetentionDays.TWO_WEEKS,
  });
}