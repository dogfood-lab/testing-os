namespace Core;

public class Ledger
{
    public int Total(int[] values)
    {
        var sum = 0;
        foreach (var value in values) sum += value;
        return sum;
    }
}
