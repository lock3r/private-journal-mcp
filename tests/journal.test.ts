// ABOUTME: Unit tests for journal writing functionality
// ABOUTME: Tests file system operations, timestamps, and formatting


import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import { JournalManager } from '../src/journal';

function getFormattedDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

describe('JournalManager', () => {
  let projectTempDir: string;
  let userTempDir: string;
  let journalManager: JournalManager;
  let originalHome: string | undefined;

  beforeEach(async () => {
    projectTempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'journal-project-test-'));
    userTempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'journal-user-test-'));
    
    // Mock HOME environment
    originalHome = process.env.HOME;
    process.env.HOME = userTempDir;
    
    journalManager = new JournalManager(projectTempDir);
  });

  afterEach(async () => {
    // Restore original HOME
    if (originalHome !== undefined) {
      process.env.HOME = originalHome;
    } else {
      delete process.env.HOME;
    }
    
    await fs.rm(projectTempDir, { recursive: true, force: true });
    await fs.rm(userTempDir, { recursive: true, force: true });
  });

  test('writes journal entry to correct file structure', async () => {
    const content = 'This is a test journal entry.';
    
    await journalManager.writeEntry(content);

    const today = new Date();
    const dateString = getFormattedDate(today);
    const dayDir = path.join(projectTempDir, dateString);
    
    const files = await fs.readdir(dayDir);
    expect(files).toHaveLength(2); // .md and .embedding files
    
    const mdFile = files.find(f => f.endsWith('.md'));
    const embeddingFile = files.find(f => f.endsWith('.embedding'));
    
    expect(mdFile).toBeDefined();
    expect(embeddingFile).toBeDefined();
    expect(mdFile).toMatch(/^\d{2}-\d{2}-\d{2}-\d{6}\.md$/);
  });

  test('creates directory structure automatically', async () => {
    const content = 'Test entry';
    
    await journalManager.writeEntry(content);

    const today = new Date();
    const dateString = getFormattedDate(today);
    const dayDir = path.join(projectTempDir, dateString);
    
    const stats = await fs.stat(dayDir);
    expect(stats.isDirectory()).toBe(true);
  });

  test('formats entry content correctly', async () => {
    const content = 'This is my journal entry content.';
    
    await journalManager.writeEntry(content);

    const today = new Date();
    const dateString = getFormattedDate(today);
    const dayDir = path.join(projectTempDir, dateString);
    const files = await fs.readdir(dayDir);
    const mdFile = files.find(f => f.endsWith('.md'));
    const filePath = path.join(dayDir, mdFile!);
    
    const fileContent = await fs.readFile(filePath, 'utf8');
    
    expect(fileContent).toContain('---');
    expect(fileContent).toContain('title: "');
    expect(fileContent).toContain('date: ');
    expect(fileContent).toContain('timestamp: ');
    expect(fileContent).toContain(' - ');
    expect(fileContent).toContain(content);
    
    // Check YAML frontmatter structure
    const lines = fileContent.split('\n');
    expect(lines[0]).toBe('---');
    expect(lines[1]).toMatch(/^title: ".*"$/);
    expect(lines[2]).toMatch(/^date: \d{4}-\d{2}-\d{2}T/);
    expect(lines[3]).toMatch(/^timestamp: \d+$/);
    expect(lines[4]).toBe('---');
    expect(lines[5]).toBe('');
    expect(lines[6]).toBe(content);
  });

  test('handles multiple entries on same day', async () => {
    await journalManager.writeEntry('First entry');
    await journalManager.writeEntry('Second entry');

    const today = new Date();
    const dateString = getFormattedDate(today);
    const dayDir = path.join(projectTempDir, dateString);
    const files = await fs.readdir(dayDir);
    
    expect(files).toHaveLength(4); // 2 .md files + 2 .embedding files
    const mdFiles = files.filter(f => f.endsWith('.md'));
    expect(mdFiles).toHaveLength(2);
    expect(mdFiles[0]).not.toEqual(mdFiles[1]);
  });

  test('handles empty content', async () => {
    const content = '';

    await journalManager.writeEntry(content);

    const today = new Date();
    const dateString = getFormattedDate(today);
    const dayDir = path.join(projectTempDir, dateString);
    const files = await fs.readdir(dayDir);

    expect(files).toHaveLength(1); // Only .md file (no embedding for empty content)
    
    const filePath = path.join(dayDir, files[0]);
    const fileContent = await fs.readFile(filePath, 'utf8');
    
    expect(fileContent).toContain('---');
    expect(fileContent).toContain('title: "');
    expect(fileContent).toContain(' - ');
    expect(fileContent).toMatch(/date: \d{4}-\d{2}-\d{2}T/);
    expect(fileContent).toMatch(/timestamp: \d+/);
  });

  test('handles large content', async () => {
    const content = 'A'.repeat(10000);
    
    await journalManager.writeEntry(content);

    const today = new Date();
    const dateString = getFormattedDate(today);
    const dayDir = path.join(projectTempDir, dateString);
    const files = await fs.readdir(dayDir);
    const filePath = path.join(dayDir, files[0]);
    
    const fileContent = await fs.readFile(filePath, 'utf8');
    expect(fileContent).toContain(content);
  });

  test('writes project notes to project directory', async () => {
    const thoughts = {
      project_notes: 'The architecture is solid'
    };

    await journalManager.writeThoughts(thoughts);

    const today = new Date();
    const dateString = getFormattedDate(today);
    const projectDayDir = path.join(projectTempDir, dateString);

    const projectFiles = await fs.readdir(projectDayDir);
    expect(projectFiles).toHaveLength(2); // .md and .embedding files

    const mdFile = projectFiles.find(f => f.endsWith('.md'));
    const projectFilePath = path.join(projectDayDir, mdFile!);
    const projectContent = await fs.readFile(projectFilePath, 'utf8');
    
    expect(projectContent).toContain('## Project Notes');
    expect(projectContent).toContain('The architecture is solid');
    expect(projectContent).not.toContain('## Feelings');
  });

  test('writes all thought categories to project directory', async () => {
    const thoughts = {
      user_context: 'User prefers clean code',
      technical_insights: 'TypeScript interfaces are powerful'
    };

    await journalManager.writeThoughts(thoughts);

    const today = new Date();
    const dateString = getFormattedDate(today);
    const projectDayDir = path.join(projectTempDir, dateString);

    const projectFiles = await fs.readdir(projectDayDir);
    expect(projectFiles).toHaveLength(2); // .md and .embedding files

    const mdFile = projectFiles.find(f => f.endsWith('.md'));
    const projectFilePath = path.join(projectDayDir, mdFile!);
    const projectContent = await fs.readFile(projectFilePath, 'utf8');

    expect(projectContent).toContain('## User Context');
    expect(projectContent).toContain('User prefers clean code');
    expect(projectContent).toContain('## Technical Insights');
    expect(projectContent).toContain('TypeScript interfaces are powerful');
  });

  test('writes multiple thought categories to project directory', async () => {
    const thoughts = {
      project_notes: 'The architecture is solid',
      user_context: 'Jesse prefers simple solutions',
      technical_insights: 'TypeScript is powerful',
      world_knowledge: 'Git workflows matter',
      wip_stuff: 'Half-finished refactoring of auth module'
    };

    await journalManager.writeThoughts(thoughts);

    const today = new Date();
    const dateString = getFormattedDate(today);

    // All categories should be in project directory
    const projectDayDir = path.join(projectTempDir, dateString);
    const projectFiles = await fs.readdir(projectDayDir);
    expect(projectFiles).toHaveLength(2); // .md and .embedding files

    const mdFile = projectFiles.find(f => f.endsWith('.md'));
    const projectContent = await fs.readFile(path.join(projectDayDir, mdFile!), 'utf8');

    // Verify all sections are present
    expect(projectContent).toContain('## Project Notes');
    expect(projectContent).toContain('The architecture is solid');
    expect(projectContent).toContain('## User Context');
    expect(projectContent).toContain('Jesse prefers simple solutions');
    expect(projectContent).toContain('## Technical Insights');
    expect(projectContent).toContain('TypeScript is powerful');
    expect(projectContent).toContain('## World Knowledge');
    expect(projectContent).toContain('Git workflows matter');
    expect(projectContent).toContain('## WIP Stuff');
    expect(projectContent).toContain('Half-finished refactoring of auth module');

    // User directory should not exist (nothing written there anymore)
    const userDayDir = path.join(userTempDir, '.private-journal', dateString);
    await expect(fs.access(userDayDir)).rejects.toThrow();
  });

  test('handles thoughts with non-project categories', async () => {
    const thoughts = {
      world_knowledge: 'Learned something interesting about databases'
    };

    await journalManager.writeThoughts(thoughts);

    const today = new Date();
    const dateString = getFormattedDate(today);

    // Now ALL categories go to project directory
    const projectDayDir = path.join(projectTempDir, dateString);
    const projectFiles = await fs.readdir(projectDayDir);
    expect(projectFiles).toHaveLength(2); // .md and .embedding files

    const mdFile = projectFiles.find(f => f.endsWith('.md'));
    const projectContent = await fs.readFile(path.join(projectDayDir, mdFile!), 'utf8');
    expect(projectContent).toContain('## World Knowledge');
    expect(projectContent).toContain('Learned something interesting about databases');

    // User directory should not exist
    const userDayDir = path.join(userTempDir, '.private-journal', dateString);
    await expect(fs.access(userDayDir)).rejects.toThrow();
  });

  test('handles thoughts with only project sections', async () => {
    const thoughts = {
      project_notes: 'This specific codebase pattern works well'
    };

    await journalManager.writeThoughts(thoughts);

    const today = new Date();
    const dateString = getFormattedDate(today);

    // Should only create project directory, not user directory
    const projectDayDir = path.join(projectTempDir, dateString);
    const projectFiles = await fs.readdir(projectDayDir);
    expect(projectFiles).toHaveLength(2); // .md and .embedding files

    const mdFile = projectFiles.find(f => f.endsWith('.md'));
    const projectContent = await fs.readFile(path.join(projectDayDir, mdFile!), 'utf8');
    expect(projectContent).toContain('## Project Notes');
    expect(projectContent).toContain('This specific codebase pattern works well');

    // User directory should not exist
    const userDayDir = path.join(userTempDir, '.private-journal', dateString);
    await expect(fs.access(userDayDir)).rejects.toThrow();
  });

});