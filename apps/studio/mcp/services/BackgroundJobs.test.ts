import { describe, expect, it } from 'vitest';
import { BackgroundJobs } from '@mcp/services/BackgroundJobs';
import { JobReport } from '@mcp/services/JobReport';
import { ToolAnswers } from '@mcp/services/ToolAnswers';

describe('BackgroundJobs', () => {
  it('refuses a second job while one runs, naming the one to wait for, and takes one again once it has ended', async () => {
    const jobs = new BackgroundJobs();
    let finish: (value: unknown) => void = () => undefined;
    const first = await jobs.start('export_video', () => new Promise((resolve) => { finish = resolve; }), 0);
    let secondStarted = false;

    await expect(jobs.start('reframe_video', async () => { secondStarted = true; }, 0)).rejects.toThrow(new RegExp(`busy with ${first.id}.*wait_for_job`));
    expect(secondStarted).toBe(false);
    expect(jobs.runningJob()).toBe(first.id);

    finish('done');
    expect(await jobs.wait(first.id, 1000)).toMatchObject({ state: 'done', result: 'done' });
    expect(jobs.runningJob()).toBeNull();
    expect((await jobs.start('reframe_video', async () => 'framed', 1000)).state).toMatchObject({ state: 'done', result: 'framed' });
  });

  it('says, while a job runs, the last step its work said it was at', async () => {
    const jobs = new BackgroundJobs();
    const report = new JobReport(new ToolAnswers());
    let say: (step: string) => void = () => undefined;
    const started = await jobs.start('open_video', (onStep) => { say = onStep; return new Promise(() => undefined); }, 0);
    expect(report.answer(started.id, started.state).content).toEqual([{ type: 'text', text: expect.stringMatching(/still running after \d+ s\. Call wait_for_job/) }]);

    say('extracting the audio (50%)');
    say('downloading the Whisper model "small" (61%)');
    const state = await jobs.wait(started.id, 0);

    expect(report.answer(started.id, state!).content).toEqual([{
      type: 'text',
      text: expect.stringMatching(new RegExp(`^Job ${started.id} \\(open_video\\) is still running after \\d+ s: downloading the Whisper model "small" \\(61%\\)\\. Call wait_for_job`)),
    }]);
  });
});
