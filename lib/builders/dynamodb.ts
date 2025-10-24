// =======================================================
// Builder + Binder for DynamoDB tables
// =======================================================

import { RemovalPolicy } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as autoscaling from 'aws-cdk-lib/aws-autoscaling';
import { Construct } from 'constructs';

// =======================================================
// Types
// =======================================================

/** Permission level to grant from table -> target */
export type TableAccess = 'read' | 'write' | 'readWrite';

export interface DynamoTableOptions {
  /** Partition key (required). */
  partitionKey: { name: string; type: dynamodb.AttributeType };
  /** Optional sort key. */
  sortKey?: { name: string; type: dynamodb.AttributeType };
  /** TTL attribute name (optional). */
  timeToLiveAttribute?: string;
  /** Billing mode. Default: PAY_PER_REQUEST. */
  billingMode?: dynamodb.BillingMode;
  /** Removal policy. Default: DESTROY. */
  removalPolicy?: RemovalPolicy;
  /** Point-in-time recovery. Default: false. */
  pointInTimeRecovery?: boolean;
  /** Enable streams by specifying a view type (optional). */
  stream?: dynamodb.StreamViewType;
  /** Optional table name override. */
  tableName?: string;
}

export interface BindOptions {
  /** IAM permission level (default: 'readWrite'). */
  access?: TableAccess;
  /**
   * Name to inject (TABLE_NAME by default):
   * - Lambda: env var
   * - EC2/ASG: exported in UserData
   */
  varName?: string;
  /**
   * Custom injector for “other” targets (ECS/EKS/etc).
   * Return true if you handled injection.
   */
  injector?: (name: string, value: string) => boolean;
}

export type BindResult =
  | { granted: TableAccess; injected: true; method: 'lambdaEnv' | 'ec2UserData' | 'custom' }
  | { granted: TableAccess; injected: false };

// =======================================================
// Table Builder
// =======================================================

/** Creates a DynamoDB table with sensible defaults. */
export function createDynamoTable(
  scope: Construct,
  id: string,
  options: DynamoTableOptions
): dynamodb.Table {
  return new dynamodb.Table(scope, id, {
    tableName: options.tableName,
    billingMode: options.billingMode ?? dynamodb.BillingMode.PAY_PER_REQUEST,
    partitionKey: options.partitionKey,
    sortKey: options.sortKey,
    timeToLiveAttribute: options.timeToLiveAttribute,
    removalPolicy: options.removalPolicy ?? RemovalPolicy.DESTROY,
    pointInTimeRecovery: options.pointInTimeRecovery ?? false,
    stream: options.stream,
  });
}

// =======================================================
// Generic Binder (table -> target)
// =======================================================

/**
 * Grants IAM perms from table to target and injects the table name when possible.
 * - Always grants via IGrantable
 * - Injects for Lambda.Function (env) and EC2/ASG (UserData)
 * - Supports a custom injector escape hatch
 */
export function bindTable(
  table: dynamodb.ITable,
  target: iam.IGrantable,
  options: BindOptions = {}
): BindResult {
  const access: TableAccess = options.access ?? 'readWrite';
  const varName = options.varName ?? 'TABLE_NAME';

  // 1) Grant IAM
  if (access === 'read') table.grantReadData(target);
  else if (access === 'write') table.grantWriteData(target);
  else table.grantReadWriteData(target);

  // 2) Inject env when we can
  if (target instanceof lambda.Function) {
    target.addEnvironment(varName, table.tableName);
    return { granted: access, injected: true, method: 'lambdaEnv' };
  }

  if (isEc2Instance(target)) {
    target.userData.addCommands(
      `echo "export ${varName}='${table.tableName}'" | sudo tee -a /etc/profile.d/app-env.sh > /dev/null`
    );
    return { granted: access, injected: true, method: 'ec2UserData' };
  }

  if (isAsg(target)) {
    target.userData.addCommands(
      `echo "export ${varName}='${table.tableName}'" | sudo tee -a /etc/profile.d/app-env.sh > /dev/null`
    );
    return { granted: access, injected: true, method: 'ec2UserData' };
  }

  if (options.injector && options.injector(varName, table.tableName)) {
    return { granted: access, injected: true, method: 'custom' };
  }

  return { granted: access, injected: false };
}

// Optional tiny helpers if you prefer explicit verbs
export const grantTableAccess = (
  table: dynamodb.ITable,
  target: iam.IGrantable,
  access: TableAccess = 'readWrite'
) => (access === 'read'
  ? table.grantReadData(target)
  : access === 'write'
  ? table.grantWriteData(target)
  : table.grantReadWriteData(target)
);

export const addTableEnv = (
  table: dynamodb.ITable,
  target: iam.IGrantable,
  varName = 'TABLE_NAME'
): boolean => {
  if (target instanceof lambda.Function) {
    target.addEnvironment(varName, table.tableName);
    return true;
  }
  return false;
};

// =======================================================
// Runtime Type Guards
// =======================================================

function isEc2Instance(x: any): x is ec2.Instance {
  return !!x && typeof x === 'object' && 'userData' in x && x.constructor?.name === 'Instance';
}

function isAsg(x: any): x is autoscaling.AutoScalingGroup {
  return !!x && typeof x === 'object' && 'userData' in x && x.constructor?.name === 'AutoScalingGroup';
}
