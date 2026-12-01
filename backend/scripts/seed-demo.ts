// Popula um ambiente com o necessário para seguir o roteiro de avaliação em
// docs/avaliacao/roteiro-tarefas.md a partir do passo 4 (gerar a grade): a
// conta de gestão, um corpo docente já existente (Ana Souza e Bruno Lima,
// citados pelo roteiro, mais outros professores para o cursinho não parecer
// vazio) vinculados a Matemática e Português com disponibilidade de segunda
// a sexta, 08:00-12:00, e a turma "Turma Extensivo" já com a matriz
// (Matemática 2x120min + Português 2x120min) e os 10 alunos de
// docs/avaliacao/alunos-avaliacao.csv matriculados — os passos 2 e 3 do
// roteiro (criar turma, importar alunos) ficam prontos de propósito.
// Aulas, grade e simulado continuam sendo criados pelo testador.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const SALT_ROUNDS = 10;
const SENHA = "avaliacao2026";

function parseTimeToDate(value: string) {
  return new Date(`1970-01-01T${value}:00.000Z`);
}

async function main() {
  const senhaHash = await bcrypt.hash(SENHA, SALT_ROUNDS);

  await prisma.user.create({
    data: {
      name: "Gestão Cursinho",
      email: "gestao@example.com",
      passwordHash: senhaHash,
      roles: ["GESTAO"]
    }
  });

  const [matematica, portugues] = await Promise.all([
    prisma.disciplina.create({ data: { nome: "Matemática", nomeNormalizado: "matemática" } }),
    prisma.disciplina.create({ data: { nome: "Português", nomeNormalizado: "português" } })
  ]);

  const disponibilidadeSegASexta = ["SEGUNDA", "TERCA", "QUARTA", "QUINTA", "SEXTA"].map((diaSemana) => ({
    diaSemana,
    horarioInicio: parseTimeToDate("08:00"),
    horarioFim: parseTimeToDate("12:00")
  }));

  // Ana e Bruno são citados pelo nome no roteiro (não renomear). Os demais
  // só existem para o cursinho parecer um ambiente real, com mais de dois
  // professores disponíveis para a geração automática de grade escolher.
  const professores = [
    { name: "Ana Souza", email: "ana@example.com" },
    { name: "Bruno Lima", email: "bruno@example.com" },
    { name: "Carla Nogueira", email: "carla@example.com" },
    { name: "Diego Pereira", email: "diego@example.com" },
    { name: "Elisa Tavares", email: "elisa@example.com" }
  ];

  for (const professor of professores) {
    await prisma.user.create({
      data: {
        name: professor.name,
        email: professor.email,
        passwordHash: senhaHash,
        roles: ["PROFESSOR"],
        disciplinas: { connect: [{ id: matematica.id }, { id: portugues.id }] },
        disponibilidades: { create: disponibilidadeSegASexta }
      }
    });
  }

  // Turma do roteiro, já com a matriz (passo 2) pronta.
  const turma = await prisma.turma.create({
    data: {
      nome: "Turma Extensivo",
      anoLetivo: 2026,
      turno: "Manhã",
      cargas: {
        create: [
          { disciplinaId: matematica.id, aulasPorSemana: 2, duracaoMinutos: 120 },
          { disciplinaId: portugues.id, aulasPorSemana: 2, duracaoMinutos: 120 }
        ]
      }
    }
  });

  // Alunos do roteiro (docs/avaliacao/alunos-avaliacao.csv), já matriculados (passo 3).
  const alunosRoteiro = [
    { nome: "Beatriz Almeida", numero: "1" },
    { nome: "Caio Ferreira", numero: "2" },
    { nome: "Daniela Rocha", numero: "3" },
    { nome: "Eduardo Martins", numero: "4" },
    { nome: "Fernanda Lopes", numero: "5" },
    { nome: "Gabriel Santos", numero: "6" },
    { nome: "Helena Ribeiro", numero: "7" },
    { nome: "Igor Carvalho", numero: "8" },
    { nome: "Juliana Mendes", numero: "9" },
    { nome: "Lucas Oliveira", numero: "10" }
  ];

  for (const aluno of alunosRoteiro) {
    await prisma.aluno.create({
      data: {
        nome: aluno.nome,
        numero: aluno.numero,
        matriculas: { create: [{ turmaId: turma.id }] }
      }
    });
  }

  console.log("Seed concluído.");
  console.log("Gestão: gestao@example.com / avaliacao2026");
  console.log("Professora (citada no roteiro): ana@example.com / avaliacao2026");
  console.log("Demais professores: bruno/carla/diego/elisa@example.com / avaliacao2026");
  console.log("Turma Extensivo já criada com 10 alunos matriculados.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
