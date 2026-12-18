import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()

const question = `# چرا ۲٫۳ گیگابایت کم است

همان چیدمان مش بی‌ساختار که روی **۲٫۷ میلیون** سلول حدود **۲٫۳ گیگابایت** از VRAM را می‌گیرد، روی یک پرونده در اندازه Fluent — نزدیک **۸ میلیون** سلول — به ته حافظه می‌رسد.

علت در خود مش است. همسایه‌ها را با اشاره‌گر نگه می‌داریم، و این تصمیم که برای CUDA گرفته شد هزینهٔ مستقیمی روی حافظهٔ کارت دارد.

برش‌ها در دایره‌های کناری است:

- ژاکوبین بدون ذخیرهٔ ماتریس
- اتصال وجهی، بدون گراف گره روی GPU
- چیدمان Structure of Arrays بدون پدینگ
`

const matrixFree = `# Matrix-free LU-SGS

The Jacobian is never assembled and never stored.

On each sweep the kernel reads flux registers that already sit on the GPU, rebuilds the diagonal and the neighbor contributions **on the fly**, and writes the updated solution. The large sparse matrix does not land in VRAM.

## Why this is the whole game

A stored block-sparse Jacobian grows with unknowns times stencil. For a coupled system that is a 7×7 block on every cell, plus another 7×7 for every face, in a format such as CSR or BSR.

Past about **2.2 million** cells that matrix alone asks for **3 to 4 GB**. The mesh has not even been counted yet.

Matrix-free LU-SGS trades a few extra flops — cheap on a GPU — for the allocation that used to end the run.

## What still has to be resident

- Conserved variables and the residual
- Geometry the flux needs: face area, face center, cell center, volume
- A compact map from each face to its left and right cell
`

const faces = `# Face-based connectivity

The CUDA solver does not receive a node graph. It receives geometry, and only the geometry it will touch.

## Cells — 4.19 million

For each cell, five scalars:

- center $(x, y, z)$
- volume $\\Omega$
- wall distance $d_{wall}$

## Faces — 9.10 million

For each face:

- index of the left cell and the right cell
- owner
- area vector $(A_x, A_y, A_z)$
- face center

## What stays on the host

Raw node coordinates, the cell-to-node table, and the heavy topology used to build the mesh live in **CPU RAM**. They are used while the mesh is prepared. They are not copied to the graphics card.

The device only keeps the arrays the sweep will stream.
`

const soa = `# Structure of arrays, no padding

Each field is its own contiguous buffer: all the $x$ coordinates, then all the $y$, then all the $z$. A warp that reads cell centers reads one coalesced stream instead of striding through a struct of \`{x, y, z, volume, wall}\`.

## No padding

Aligned padding is a habit from array-of-structures layouts, where each record is rounded up so the next one starts on a friendly boundary. Here the record does not exist. The buffer length is the cell count, and the next field starts at the next allocation.

That is the third cut, after dropping the Jacobian and dropping the node graph. Same mesh. Three places we used to pay for data the kernel never asked to see.
`

const map = `flowchart TB
  subgraph host["CPU RAM"]
    nodes["Node coordinates"]
    topo["Cell to node table"]
  end
  subgraph device["GPU VRAM"]
    cells["Cells: x y z, volume, wall distance"]
    faces["Faces: left, right, owner, area"]
    sol["Solution and residual"]
  end
  nodes --> cells
  topo --> faces
  cells --> sweep["Matrix-free LU-SGS"]
  faces --> sweep
  sol --> sweep
  sweep --> sol`

const stencil = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 300" fill="none">
  <rect width="440" height="300" rx="20" fill="#f6f1e7"/>
  <circle cx="78" cy="150" r="34" fill="#f3e2d4" stroke="#1e1a16" stroke-width="1.6"/>
  <circle cx="362" cy="150" r="34" fill="#f3e2d4" stroke="#1e1a16" stroke-width="1.6"/>
  <circle cx="220" cy="52" r="34" fill="#f3e2d4" stroke="#1e1a16" stroke-width="1.6"/>
  <circle cx="220" cy="248" r="34" fill="#f3e2d4" stroke="#1e1a16" stroke-width="1.6"/>
  <path d="M112 150 H168" stroke="#1e1a16" stroke-width="1.4"/>
  <path d="M272 150 H328" stroke="#1e1a16" stroke-width="1.4"/>
  <path d="M220 86 V112" stroke="#1e1a16" stroke-width="1.4"/>
  <path d="M220 188 V214" stroke="#1e1a16" stroke-width="1.4"/>
  <rect x="154" y="143" width="14" height="14" rx="2" fill="#c6a15b" stroke="#1e1a16"/>
  <rect x="272" y="143" width="14" height="14" rx="2" fill="#c6a15b" stroke="#1e1a16"/>
  <circle cx="220" cy="150" r="46" fill="#e08a4f" stroke="#1e1a16" stroke-width="1.8"/>
  <text x="220" y="146" text-anchor="middle" font-family="Georgia, serif" font-size="14" fill="#2a1408">cell</text>
  <text x="220" y="164" text-anchor="middle" font-family="Georgia, serif" font-size="11" fill="#2a1408">volume</text>
  <text x="78" y="154" text-anchor="middle" font-family="Georgia, serif" font-size="12" fill="#1e1a16">L</text>
  <text x="362" y="154" text-anchor="middle" font-family="Georgia, serif" font-size="12" fill="#1e1a16">R</text>
  <text x="220" y="56" text-anchor="middle" font-family="Georgia, serif" font-size="12" fill="#1e1a16">N</text>
  <text x="220" y="252" text-anchor="middle" font-family="Georgia, serif" font-size="12" fill="#1e1a16">S</text>
</svg>`

async function main() {
  await prisma.link.deleteMany()
  await prisma.note.deleteMany()
  await prisma.project.deleteMany()

  const project = await prisma.project.create({
    data: {
      name: "Unstructured CUDA solver",
      summary:
        "What stays on the card when the mesh stops fitting. Matrix-free LU-SGS, face connectivity, structure of arrays.",
      accent: "#e08a4f",
    },
  })

  const notes = await Promise.all([
    prisma.note.create({
      data: {
        projectId: project.id,
        title: "صورت مسئله",
        content: question,
        kind: "markdown",
        color: "#a33b4f",
        x: -260,
        y: 10,
      },
    }),
    prisma.note.create({
      data: {
        projectId: project.id,
        title: "Matrix-free LU-SGS",
        content: matrixFree,
        kind: "markdown",
        color: "#e08a4f",
        x: 20,
        y: -150,
      },
    }),
    prisma.note.create({
      data: {
        projectId: project.id,
        title: "Face connectivity",
        content: faces,
        kind: "markdown",
        color: "#6d7ea8",
        x: 300,
        y: 20,
      },
    }),
    prisma.note.create({
      data: {
        projectId: project.id,
        title: "Structure of arrays",
        content: soa,
        kind: "markdown",
        color: "#4f7d4f",
        x: 20,
        y: 210,
      },
    }),
    prisma.note.create({
      data: {
        projectId: project.id,
        title: "Where memory lives",
        content: map,
        kind: "mermaid",
        color: "#c6a15b",
        x: 330,
        y: 250,
      },
    }),
    prisma.note.create({
      data: {
        projectId: project.id,
        title: "Cell stencil",
        content: stencil,
        kind: "svg",
        color: "#3d8b8b",
        x: -40,
        y: 390,
      },
    }),
  ])

  const [questionNote, matrix, face, arrays, diagram, drawing] = notes
  const pairs: [string, string][] = [
    [questionNote.id, matrix.id],
    [matrix.id, face.id],
    [face.id, arrays.id],
    [face.id, diagram.id],
    [diagram.id, drawing.id],
  ]

  await prisma.link.createMany({
    data: pairs.map(([sourceId, targetId]) => ({
      projectId: project.id,
      sourceId,
      targetId,
    })),
  })
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error)
    await prisma.$disconnect()
    process.exit(1)
  })
