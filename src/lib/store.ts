import { openDB, type DBSchema, type IDBPDatabase } from 'idb'

export interface Tree {
  id: string
  title: string
  description?: string
  rootNodeId: string
  createdAt: number
}

export interface TreeNode {
  id: string
  treeId: string
  parentId: string | null
  audioBlobKey?: string
  createdAt: number
}

interface MonkeDB extends DBSchema {
  trees: {
    key: string
    value: Tree
  }
  nodes: {
    key: string
    value: TreeNode
    indexes: {
      'by-tree': string
    }
  }
  blobs: {
    key: string
    value: Blob
  }
}

const DB_NAME = 'monke-branch'
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase<MonkeDB>> | null = null

function getDB(): Promise<IDBPDatabase<MonkeDB>> {
  if (!dbPromise) {
    dbPromise = openDB<MonkeDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore('trees', { keyPath: 'id' })

        const nodeStore = db.createObjectStore('nodes', { keyPath: 'id' })
        nodeStore.createIndex('by-tree', 'treeId')

        db.createObjectStore('blobs')
      },
    })
  }
  return dbPromise
}

export async function createTree(title: string, description?: string): Promise<Tree> {
  const db = await getDB()
  const id = crypto.randomUUID()
  const rootId = crypto.randomUUID()
  const now = Date.now()

  const tree: Tree = {
    id,
    title,
    description,
    rootNodeId: rootId,
    createdAt: now,
  }

  const root: TreeNode = {
    id: rootId,
    treeId: id,
    parentId: null,
    createdAt: now,
  }

  const tx = db.transaction(['trees', 'nodes'], 'readwrite')
  await Promise.all([tx.objectStore('trees').add(tree), tx.objectStore('nodes').add(root)])
  await tx.done

  return tree
}

export async function getTree(id: string): Promise<Tree | undefined> {
  const db = await getDB()
  return db.get('trees', id)
}

export async function listTrees(): Promise<Tree[]> {
  const db = await getDB()
  const trees = await db.getAll('trees')
  return trees.sort((a, b) => b.createdAt - a.createdAt)
}

export async function addNode(
  treeId: string,
  parentId: string,
  audioBlobKey?: string
): Promise<TreeNode> {
  const db = await getDB()
  const node: TreeNode = {
    id: crypto.randomUUID(),
    treeId,
    parentId,
    audioBlobKey,
    createdAt: Date.now(),
  }
  await db.add('nodes', node)
  return node
}

export async function getNode(id: string): Promise<TreeNode | undefined> {
  const db = await getDB()
  return db.get('nodes', id)
}

export async function updateNode(node: TreeNode): Promise<void> {
  const db = await getDB()
  await db.put('nodes', node)
}

export async function getNodesByTree(treeId: string): Promise<TreeNode[]> {
  const db = await getDB()
  const index = db.transaction('nodes').store.index('by-tree')
  const nodes = await index.getAll(treeId)
  return nodes.sort((a, b) => a.createdAt - b.createdAt)
}

export async function getAudioBlob(key: string): Promise<Blob | undefined> {
  const db = await getDB()
  return db.get('blobs', key)
}

export async function saveAudioBlob(key: string, blob: Blob): Promise<void> {
  const db = await getDB()
  await db.put('blobs', blob, key)
}
