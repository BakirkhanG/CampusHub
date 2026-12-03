using System.Text.Json;
using collegeManagment.Api.Models;

namespace collegeManagment.Api.Services;

public sealed class NoticeStore(string filePath)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly SemaphoreSlim _lock = new(1, 1);
    private List<Notice> _notices = [];
    private bool _loaded;

    public async Task<IReadOnlyList<Notice>> GetNoticesAsync(bool includeExpired)
    {
        await _lock.WaitAsync();
        try
        {
            await EnsureLoadedAsync();
            var today = Today();
            return _notices
                .Where(notice => includeExpired || !IsExpired(notice, today))
                .OrderByDescending(notice => notice.IsPinned)
                .ThenByDescending(notice => notice.PublishedOn)
                .ToArray();
        }
        finally
        {
            _lock.Release();
        }
    }

    public async Task<IReadOnlyList<Notice>> GetPinnedNoticesAsync()
    {
        await _lock.WaitAsync();
        try
        {
            await EnsureLoadedAsync();
            var today = Today();
            return _notices
                .Where(notice => notice.IsPinned && !IsExpired(notice, today))
                .OrderByDescending(notice => notice.PublishedOn)
                .ToArray();
        }
        finally
        {
            _lock.Release();
        }
    }

    public async Task<Notice?> GetNoticeAsync(Guid id)
    {
        await _lock.WaitAsync();
        try
        {
            await EnsureLoadedAsync();
            return _notices.FirstOrDefault(notice => notice.Id == id);
        }
        finally
        {
            _lock.Release();
        }
    }

    public async Task<CreateNoticeResult> CreateNoticeAsync(
        string title,
        string body,
        NoticeAudience audience,
        DateOnly publishedOn,
        DateOnly? expiration,
        bool isPinned)
    {
        await _lock.WaitAsync();
        try
        {
            await EnsureLoadedAsync();
            if (isPinned && CountActivePinned() >= 3)
            {
                return new CreateNoticeResult(null, true);
            }

            var notice = new Notice(
                Guid.NewGuid(),
                title,
                body,
                audience,
                publishedOn,
                expiration,
                isPinned,
                DateTime.UtcNow);
            _notices.Add(notice);
            await SaveAsync();
            return new CreateNoticeResult(notice, false);
        }
        finally
        {
            _lock.Release();
        }
    }

    public async Task<PinNoticeResult> SetPinnedAsync(Guid id, bool isPinned)
    {
        await _lock.WaitAsync();
        try
        {
            await EnsureLoadedAsync();
            var index = _notices.FindIndex(notice => notice.Id == id);
            if (index < 0)
            {
                return new PinNoticeResult(null, true, false);
            }

            var notice = _notices[index];
            if (isPinned && !notice.IsPinned && CountActivePinned() >= 3)
            {
                return new PinNoticeResult(null, false, true);
            }

            var updated = notice with { IsPinned = isPinned };
            _notices[index] = updated;
            await SaveAsync();
            return new PinNoticeResult(updated, false, false);
        }
        finally
        {
            _lock.Release();
        }
    }

    private int CountActivePinned()
    {
        var today = Today();
        return _notices.Count(notice => notice.IsPinned && !IsExpired(notice, today));
    }

    private async Task EnsureLoadedAsync()
    {
        if (_loaded)
        {
            return;
        }

        if (File.Exists(filePath))
        {
            await using var stream = File.OpenRead(filePath);
            _notices = await JsonSerializer.DeserializeAsync<List<Notice>>(stream, JsonOptions)
                ?? throw new InvalidDataException($"Notice data at '{filePath}' is empty or invalid.");
        }

        _loaded = true;
    }

    private async Task SaveAsync()
    {
        var directory = Path.GetDirectoryName(filePath)
            ?? throw new InvalidOperationException("The notice data file must have a parent directory.");
        Directory.CreateDirectory(directory);

        var temporaryPath = $"{filePath}.tmp";
        await using (var stream = File.Create(temporaryPath))
        {
            await JsonSerializer.SerializeAsync(stream, _notices, JsonOptions);
        }

        File.Move(temporaryPath, filePath, true);
    }

    private static DateOnly Today() => DateOnly.FromDateTime(DateTime.UtcNow);

    private static bool IsExpired(Notice notice, DateOnly today) =>
        notice.Expiration is not null && notice.Expiration < today;
}

public sealed record CreateNoticeResult(Notice? Notice, bool IsPinnedLimit);

public sealed record PinNoticeResult(Notice? Notice, bool NotFound, bool IsPinnedLimit);
