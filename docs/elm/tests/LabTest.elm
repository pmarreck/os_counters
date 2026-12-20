module LabTest exposing (suite)

import Expect
import Json.Encode as Encode
import Lab exposing (Action(..), Feedback(..), State(..))
import Race
import Test exposing (Test, describe, test)


reply : Int -> Int -> Encode.Value
reply id writes =
    Encode.object
        [ ( "tag", Encode.string "result" )
        , ( "id", Encode.int id )
        , ( "writes", Encode.int writes )
        , ( "code", Encode.int 0 )
        , ( "stdout", Encode.string "" )
        , ( "stderr", Encode.string "" )
        ]


suite : Test
suite =
    let
        initial : Lab.Model
        initial =
            Lab.init True True

        pending : Lab.Model
        pending =
            Lab.start (Submit "a b a b") initial |> Tuple.first

        done : Lab.Model
        done =
            Lab.receive (reply 1 2) pending

        request : String -> Maybe Lab.Request
        request input =
            Lab.start (Submit input) initial |> Tuple.second

        rejected : Encode.Value -> Bool
        rejected payload =
            let
                model : Lab.Model
                model =
                    Lab.receive payload pending
            in
            case model.state of
                Ready (Problem _) ->
                    model.race == Race.empty

                _ ->
                    False
    in
    describe "Counter lab"
        [ test "a split update can lose a write" <|
            \_ -> Expect.equal ( 1, 2 ) ( done.race.split, done.race.total )
        , test "presets start a fresh schedule and run through the same engine" <|
            \_ ->
                Lab.start (Preset "AABB") done
                    |> Tuple.first
                    |> Lab.receive (reply 2 2)
                    |> .race
                    |> .split
                    |> Expect.equal 2
        , test "simulation preserves an outstanding write at the six-write limit" <|
            \_ ->
                let
                    before : Lab.Model
                    before =
                        Lab.start (Submit "aaaaaaaaaab") (Lab.init False True) |> Tuple.first
                in
                Expect.equal
                    ( before.race, 6 )
                    ( (Lab.start (Submit "a") before |> Tuple.first).race
                    , (Lab.start (Submit "b") before |> Tuple.first).race.total
                    )
        , test "invalid batches do not partially commit" <|
            \_ -> Expect.equal done.race (Lab.start (Submit "abaz") done |> Tuple.first).race
        , test "malformed and inconsistent replies preserve the last committed counters" <|
            \_ -> Expect.equal [ True, True ] (List.map rejected [ Encode.null, reply 1 3 ])
        , test "late and duplicate replies cannot overwrite a result" <|
            \_ -> Expect.equal ( pending, done ) ( Lab.receive (reply 0 2) pending, Lab.receive (reply 1 0) done )
        , test "arguments stay separate" <|
            \_ ->
                request "counter set batch_7 -22"
                    |> Maybe.map .args
                    |> Expect.equal (Just [ "set", "batch_7", "-22" ])
        , test "paths, out-of-range integers and shell directives cannot reach storage" <|
            \_ ->
                List.filterMap request [ "counter get ../a", "counter set x 2147483648", "counter get done; ls", "counter --test" ]
                    |> Expect.equal []
        , test "reset clears both workspaces" <|
            \_ -> Expect.equal (Just { id = 1, writes = 0, reset = True, args = [] }) (request "reset")
        ]
