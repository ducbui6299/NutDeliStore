# A separate TypeScript API and local MongoDB for fullstack learning

NutDeli uses a Next.js/React frontend and a separate Express REST API,
both written in TypeScript in one repository, backed by the existing local
MongoDB Community installation. The API separates HTTP handling, business
rules and database access, using the official MongoDB Node.js driver.
This exposes the full request-to-database flow for a frontend developer
learning backend development while keeping local operation free of hosted
service fees.

A single fullstack Next.js application would reduce setup, but a separate
API makes backend responsibilities and HTTP contracts explicit. NestJS
would provide more framework conventions; Express offers a smaller core
for learning those responsibilities directly. PostgreSQL remains a valid
free local choice, but MongoDB reuses a running installation and supports
the owner's interest in this stack.

The tradeoff is that frontend and API must be run and built separately.
Before order creation relies on multi-document transactions, verify a
suitable MongoDB replica-set configuration; a running standalone service
is not sufficient evidence. The first delivery milestone is a production
build running locally, with online hosting deferred.
