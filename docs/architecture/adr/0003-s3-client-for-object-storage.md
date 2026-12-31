---
id: "0003"
status: accepted
tool: '@aws-sdk/client-s3'
reason: The maintained S3 client works with self-hosted S3-compatible stores, so image storage needs no custom protocol code.
sources:
  - https://github.com/aws/aws-sdk-js-v3
recheck: 2027-06-01
---
# 0003: Use the AWS SDK S3 Client for Object Storage

`S3ImageStorage` is the only module that imports the SDK. The worker still stores images on local disk; nothing selects the S3 adapter yet.
