import { Collection, Document, MongoClient, ServerApiVersion } from "mongodb";

declare global {
  // eslint-disable-next-line no-var
  var _rogueGptMongoClientPromise: Promise<MongoClient> | undefined;
}

function resolveMongoUri(): string {
  const uri = process.env.MONGODB_URI || process.env.ROGUEGPT_MONGO_URI;
  if (!uri) {
    throw new Error(
      "MONGODB_URI is not configured. Set MONGODB_URI in web/.env.local or deployment environment."
    );
  }
  return uri;
}

export async function getMongoClient(): Promise<MongoClient> {
  if (!global._rogueGptMongoClientPromise) {
    const client = new MongoClient(resolveMongoUri(), {
      serverApi: {
        version: ServerApiVersion.v1,
        strict: false,
        deprecationErrors: false,
      },
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
    global._rogueGptMongoClientPromise = client.connect().catch((err) => {
      global._rogueGptMongoClientPromise = undefined;
      throw err;
    });
  }
  return global._rogueGptMongoClientPromise;
}

export async function getFragmentsCollection(): Promise<Collection<Document>> {
  const client = await getMongoClient();
  const dbName = process.env.MONGODB_DB || "realorfake";
  const collectionName = process.env.MONGODB_COLLECTION || "fragments";
  return client.db(dbName).collection(collectionName);
}
