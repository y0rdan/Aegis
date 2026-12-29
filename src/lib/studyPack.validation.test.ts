import { describe, expect, it } from 'vitest'
import { mergeExamQuestions, readModelExtras } from './studyPack'

describe('model exam validation', () => {
  it('drops questions with a missing or non-integer correctIndex', () => {
    const extras = readModelExtras({
      examQuestions: [
        {
          prompt: 'Where does the Krebs cycle run?',
          choices: ['Matrix', 'Nucleus', 'Cytosol only', 'Cell wall'],
          explanation: 'It runs in the matrix.',
          topic: 'Krebs cycle',
        },
        {
          prompt: 'What is glycolysis in cells?',
          choices: ['Splitting glucose', 'Copying DNA', 'Building a membrane', 'Storing fat'],
          correctIndex: '0',
          explanation: 'Glycolysis splits glucose.',
          topic: 'Glycolysis',
        },
        {
          prompt: 'What is the role of oxygen here?',
          choices: ['Final electron acceptor', 'Copying DNA', 'Building a membrane', 'Storing fat'],
          correctIndex: 1.5,
          explanation: 'Oxygen accepts electrons.',
          topic: 'Respiration',
        },
        {
          prompt: 'Which organelle makes most ATP?',
          choices: ['Mitochondrion', 'Nucleus', 'Ribosome', 'Golgi body'],
          correctIndex: 0,
          explanation: 'The notes place ATP production in mitochondria.',
          topic: 'Organelles',
        },
      ],
    })
    expect(extras.examQuestions).toHaveLength(1)
    expect(extras.examQuestions[0]?.prompt).toMatch(/ATP/)
  })

  it('drops questions whose correct choice repeats the prompt', () => {
    const extras = readModelExtras({
      examQuestions: [
        {
          prompt: 'What is a firewall?',
          choices: ['What is a firewall?', 'A router', 'A switch', 'A cable'],
          correctIndex: 0,
          explanation: 'Repeats the prompt.',
          topic: 'Network',
        },
        {
          prompt: 'What does a firewall filter?',
          choices: ['Network traffic', 'Disk sectors', 'CPU caches', 'Screen pixels'],
          correctIndex: 0,
          explanation: 'The notes say a firewall filters traffic.',
          topic: 'Network',
        },
      ],
    })
    expect(extras.examQuestions.map((question) => question.prompt)).toEqual(['What does a firewall filter?'])
  })

  it('merges near-duplicate exam prompts from parallel chunks', () => {
    const first = readModelExtras({
      examQuestions: [
        {
          prompt: 'What is glycolysis?',
          choices: ['Splitting glucose', 'Copying DNA', 'Building a membrane', 'Storing fat'],
          correctIndex: 0,
          explanation: 'Glycolysis splits glucose.',
          topic: 'Glycolysis',
        },
      ],
    })
    const second = readModelExtras({
      examQuestions: [
        {
          prompt: 'What is glycolysis',
          choices: ['Splitting glucose', 'Copying DNA', 'Building a membrane', 'Storing fat'],
          correctIndex: 0,
          explanation: 'Glycolysis splits glucose.',
          topic: 'Glycolysis',
        },
        {
          prompt: 'Where does the Krebs cycle run?',
          choices: ['Matrix', 'Nucleus', 'Cytosol only', 'Cell wall'],
          correctIndex: 0,
          explanation: 'It runs in the matrix.',
          topic: 'Krebs cycle',
        },
      ],
    })
    expect(mergeExamQuestions([first.examQuestions, second.examQuestions]).map((question) => question.topic)).toEqual([
      'Glycolysis',
      'Krebs cycle',
    ])
  })
})
