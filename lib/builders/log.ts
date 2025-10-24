import { RemovalPolicy } from 'aws-cdk-lib';
import * as logs from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';

export interface LogGroupOptions {
  /** Number of days to retain logs. Default: TWO_WEEKS */
  retentionDays?: logs.RetentionDays;
  /** Whether to retain logs after stack deletion. Default: DESTROY */
  removalPolicy?: RemovalPolicy;
  /** Optional name override */
  logGroupName?: string;
}

/**
 * Creates a CloudWatch Log Group with consistent defaults.
 */
export function createLogGroup(
  scope: Construct,
  id: string,
  opts: LogGroupOptions = {}
): logs.LogGroup {
  return new logs.LogGroup(scope, id, {
    logGroupName: opts.logGroupName,
    retention: opts.retentionDays ?? logs.RetentionDays.TWO_WEEKS,
    removalPolicy: opts.removalPolicy ?? RemovalPolicy.DESTROY,
  });
}