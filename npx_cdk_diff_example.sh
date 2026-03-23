user@WORKSTATION:~/projects/demo-service$ npx cdk diff
start: Building demo-service-dev Template
success: Built demo-service-dev Template
start: Publishing demo-service-dev Template (123456789012-us-east-1-23827cf9)
success: Published demo-service-dev Template (123456789012-us-east-1-23827cf9)
Hold on while we create a read-only change set to get a diff with accurate replacement information (use --no-change-set to use a less accurate but faster template-only diff)

Stack DemoServiceStack (demo-service-dev)
Template
[-] AWSTemplateFormatVersion AWSTemplateFormatVersion: 2010-09-09
[-] Description Description: The AWS CloudFormation template for this Serverless application

Parameters
[+] Parameter BootstrapVersion BootstrapVersion: {"Type":"AWS::SSM::Parameter::Value<String>","Default":"/cdk-bootstrap/xxxyyyzzz/version","Description":"Version of the CDK Bootstrap resources in this environment, automatically retrieved from SSM Parameter Store. [cdk:skip]"}

Resources
[-] AWS::Lambda::Version FuncLambdaVersiongXuUbtTfhjhjfHJFDHFHFJKvCd1bk1nQcNSGAKO4 orphan
[+] AWS::Lambda::Version LambdaConstruct/Function/CurrentVersion LambdaConstructFunctionCurrentVersion2341192A815a2321nkjbHKJHK01a4da54c
[~] AWS::Logs::LogGroup LambdaConstruct/LambdaLogGroup FuncLogGroup
 ├─ [~] Tags
 │   └─ @@ -1,18 +1,18 @@
 │      [ ] [
 │      [ ]   {
 │      [-]     "Key": "name",
 │      [-]     "Value": "lambda-demo-service-dev"
 │      [+]     "Key": "Cost Center",
 │      [+]     "Value": "DEMO"
 │      [ ]   },
 │      [ ]   {
 │      [ ]     "Key": "Environment",
 │      [ ]     "Value": "DEMO-SERVICE"
 │      [ ]   },
 │      [ ]   {
 │      [-]     "Key": "Project",
 │      [-]     "Value": "Demo Project"
 │      [+]     "Key": "name",
 │      [+]     "Value": "lambda-demo-service-dev"
 │      [ ]   },
 │      [ ]   {
 │      [-]     "Key": "Cost Center",
 │      [-]     "Value": "DEMO"
 │      [+]     "Key": "Project",
 │      [+]     "Value": "Demo Project"
 │      [ ]   }
 │      [ ] ]
 ├─ [+] DeletionPolicy
 │   └─ Retain
 └─ [+] UpdateReplacePolicy
     └─ Retain
[~] AWS::Lambda::Function LambdaConstruct/Function FuncLambdaFunction
 ├─ [~] Code
 │   ├─ [~] .S3Bucket:
 │   │   ├─ [-] deploy-lambda-bucket-dev
 │   │   └─ [+] cdk-xxxyyyzzz-assets-123456789012-us-east-1
 │   └─ [~] .S3Key:
 │       ├─ [-] serverless/demo-service/dev/123456789011-2026-03-05T15:00:19.316Z/demo-service.zip
 │       └─ [+] 2bac37b6aae527420d5bc34c101e80980e25482d270a0fb632523f9f3fc0b553.zip
 ├─ [~] Handler
 │   ├─ [-] dist/index.handler
 │   └─ [+] index.handler
 ├─ [~] Runtime
 │   ├─ [-] nodejs18.x
 │   └─ [+] nodejs24.x
 └─ [~] Tags
     └─ @@ -1,18 +1,18 @@
        [ ] [
        [ ]   {
        [-]     "Key": "name",
        [-]     "Value": "lambda-demo-service-dev"
        [+]     "Key": "Cost Center",
        [+]     "Value": "DEMO"
        [ ]   },
        [ ]   {
        [ ]     "Key": "Environment",
        [ ]     "Value": "DEMO-SERVICE"
        [ ]   },
        [ ]   {
        [-]     "Key": "Project",
        [-]     "Value": "Demo Project"
        [+]     "Key": "name",
        [+]     "Value": "lambda-demo-service-dev"
        [ ]   },
        [ ]   {
        [-]     "Key": "Cost Center",
        [-]     "Value": "DEMO"
        [+]     "Key": "Project",
        [+]     "Value": "Demo Project"
        [ ]   }
        [ ] ]
[~] AWS::Lambda::EventInvokeConfig LambdaConstruct/FuncLambdaEvConf FuncLambdaEvConf
 └─ [+] DependsOn
     └─ ["FuncLambdaFunction"]
[~] AWS::IAM::Role IamConstruct/LambdaRole LambdaRole
 ├─ [~] AssumeRolePolicyDocument
 │   └─ [~] .Statement:
 │       └─ @@ -1,11 +1,9 @@
 │          [ ] [
 │          [ ]   {
 │          [+]     "Action": "sts:AssumeRole",
 │          [ ]     "Effect": "Allow",
 │          [ ]     "Principal": {
 │          [-]       "Service": [
 │          [-]         "lambda.amazonaws.com"
 │          [-]       ]
 │          [-]     },
 │          [-]     "Action": "sts:AssumeRole"
 │          [+]       "Service": "lambda.amazonaws.com"
 │          [+]     }
 │          [ ]   }
 │          [ ] ]
 └─ [+] Tags
     └─ [{"Key":"Cost Center","Value":"DEMO"},{"Key":"Environment","Value":"DEMO-SERVICE"},{"Key":"name","Value":"lambda-demo-service-dev"},{"Key":"Project","Value":"Demo Project"}]

Outputs
[~] Output FuncLambdaFunctionQualifiedArn FuncLambdaFunctionQualifiedArn: {"Description":"Current Lambda function version","Value":{"Ref":"FuncLambdaVersiongXuUbtTeuwisjJgVKVCLhbUVJvJVKvKVGJGGAKO4"},"Export":{"Name":"sls-demo-service-dev-FuncLambdaFunctionQualifiedArn"}} to {"Value":{"Ref":"LambdaConstructFunctionCurrentVersion2341192A815af30efed892248fa76ca01a4da54c"},"Export":{"Name":"sls-demo-service-dev-FuncLambdaFunctionQualifiedArn"}}



✨  Number of stacks with differences: 1


NOTICES         (What's this? https://github.com/aws/aws-cdk/wiki/CLI-Notices)

37013   (cli) cdk watch triggers deployment unexpectedly or not at all

        Overview: Do not use 'cdk watch' with this version of the cdk cli.
                  Upgrade to ^2.1106.0.

        Affected versions: cli: >=2.1103.0 <2.1106.0

        More information at: https://github.com/aws/aws-cdk/issues/37013


34892   CDK CLI collects telemetry data on command usage starting at version 2.1100.0 (unless opted out)

        Overview: We do not collect customer content and we anonymize the
                  telemetry we do collect. See the attached issue for more
                  information on what data is collected, why, and how to
                  opt-out. Telemetry will NOT be collected for any CDK CLI
                  version prior to version 2.1100.0 - regardless of
                  opt-in/out. You can also view the telemetry we collect by
                  logging it to a local file, by adding
                  `--telemetry-file=my/local/file` to any `cdk` command.

        Affected versions: cli: >=2.1100.0 <2.1106.1

        More information at: https://github.com/aws/aws-cdk/issues/34892


If you don’t want to see a notice anymore, use "cdk acknowledge <id>". For example, "cdk acknowledge 37013".
user@WORKSTATION:~/projects/demo-service$ ^C
user@WORKSTATION:~/projects/demo-service$ 